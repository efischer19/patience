/** App glue: the saved game, the toolbar, the dialogs, stats, settings, and auto-complete. */
import { cardName } from "./core/cards.js";
import { type Game, canUndo, newGame, play, undo } from "./core/history.js";
import { type DealRef, dealOf, dealQuery, matchesLink, parseDealNumber, parseDealQuery } from "./core/deal-link.js";
import { type Move, pile } from "./core/table.js";
import { describeStuckMessage, isStuck } from "./core/stuck.js";
import { variantOf } from "./core/variants.js";
import { MODE_NAMES, type SavedGame, type Settings, modeOf, recordAbandoned, recordPlayed, recordWin } from "./core/records.js";
import { randomSeed } from "./core/rng.js";
import { Board, pileName } from "./ui/board.js";
import { applyTheme, bindSettings, fillSettings, formatDuration, renderStats, toggledTheme } from "./ui/panels.js";
import { KEYS, loadGame, loadSettings, loadStats, saveGame, saveSettings, saveStats } from "./ui/storage.js";
import { setUpStuckNotice } from "./ui/stuck.js";
import { setUpUpdates } from "./ui/updates.js";

const $ = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el;
};

const boardEl = $<HTMLElement>("#board");
const live = $<HTMLElement>("#live");
const movesEl = $<HTMLElement>("#moves");
const scoreEl = $<HTMLElement>("#score");
const timeEl = $<HTMLTimeElement>("#time");
const dealEl = $<HTMLElement>("#deal");
const undoButton = $<HTMLButtonElement>("#undo");
const newButton = $<HTMLButtonElement>("#new");
const confirmNew = $<HTMLDialogElement>("#confirm-new");
const winDialog = $<HTMLDialogElement>("#win");
const winText = $<HTMLElement>("#win-text");
const helpDialog = $<HTMLDialogElement>("#help");
const statsDialog = $<HTMLDialogElement>("#stats");
const settingsDialog = $<HTMLDialogElement>("#settings");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let settings: Settings = loadSettings();
let stats = loadStats();
let saved: SavedGame = startingGame();
let finishing = false;
/** When the clock last started running (performance.now()), or null while stopped. */
let runningSince: number | null = null;

function fresh(ref: DealRef): SavedGame {
  return { version: 1, game: newGame(ref.game, ref.seed, { drawCount: ref.drawCount, suits: ref.suits }), elapsedMs: 0, counted: false, won: false };
}

/** A deal in the game and options chosen in Settings: what "New deal" deals. */
function settingsDeal(seed: number): DealRef {
  return { game: settings.game, seed, drawCount: settings.drawCount, suits: settings.spiderSuits };
}

/** Keep the address bar on the current deal, so a copied URL replays it. */
function showDealInUrl(): void {
  history.replaceState(null, "", `${location.pathname}?${dealQuery(dealOf(saved.game.state))}`);
}

/** Resume the saved game, unless the link asks for a different deal or a new one. */
function startingGame(): SavedGame {
  const link = parseDealQuery(location.search);
  const wantsNew = new URLSearchParams(location.search).has("new");
  const previous = loadGame();
  if (previous && !wantsNew && !previous.won && matchesLink(dealOf(previous.game.state), link)) return previous;
  if (previous?.counted && !previous.won) {
    stats = recordAbandoned(stats, modeOf(previous.game.state));
    saveStats(stats);
  }
  const base = settingsDeal(randomSeed());
  return fresh({
    game: link.game ?? base.game,
    seed: link.seed ?? base.seed,
    drawCount: link.drawCount ?? base.drawCount,
    suits: link.suits ?? base.suits,
  });
}

// ---- the clock: only active play counts ----

const clockShouldRun = () => saved.counted && !saved.won && document.visibilityState === "visible";

function syncClock(): void {
  const now = performance.now();
  if (runningSince !== null) {
    saved = { ...saved, elapsedMs: saved.elapsedMs + Math.round(now - runningSince) };
  }
  runningSince = clockShouldRun() ? now : null;
}

/** Active play time so far, including the running stretch. */
const elapsed = () => saved.elapsedMs + (runningSince === null ? 0 : Math.round(performance.now() - runningSince));

function showTime(): void {
  const ms = elapsed();
  timeEl.textContent = formatDuration(ms);
  timeEl.dateTime = `PT${Math.round(ms / 1000)}S`;
}
setInterval(() => {
  if (settings.showTimer && runningSince !== null) showTime();
}, 1000);

function showExtras(): void {
  $<HTMLElement>("#score-stat").hidden = !settings.showScore;
  $<HTMLElement>("#time-stat").hidden = !settings.showTimer;
}

function persist(): void {
  syncClock();
  saveGame(saved);
}

// ---- moves ----

function announce(message: string): void {
  // Clear first so repeating the same message is still read out.
  live.textContent = "";
  requestAnimationFrame(() => (live.textContent = message));
}

function describe(move: Move, before: Game, after: Game): string {
  if (move.type === "draw") {
    if (before.state.stock.length === 0) return "Turned the waste over.";
    const top = after.state.waste.at(-1);
    return top ? `Drew ${cardName(top)}.` : "Drew.";
  }
  const source = pile(before.state, move.from);
  const first = source[source.length - move.count];
  const what = first ? cardName(first) + (move.count > 1 ? ` and ${move.count - 1} more` : "") : "Cards";
  const flipped = move.from.kind === "tableau" ? pile(after.state, move.from).at(-1) : undefined;
  const wasDown = move.from.kind === "tableau" && source[source.length - move.count - 1]?.faceUp === false;
  return `Moved ${what} to ${pileName(move.to)}.${wasDown && flipped ? ` Turned up ${cardName(flipped)}.` : ""}`;
}

/** Apply a move to the saved game, counting the deal as played on its first move. */
function commit(move: Move): string | null {
  const result = play(saved.game, move);
  if (!result.ok) return capitalise(result.error) + ".";
  syncClock();
  if (!saved.counted) {
    stats = recordPlayed(stats, modeOf(saved.game.state));
    saveStats(stats);
  }
  saved = { ...saved, game: result.game, counted: true };
  return null;
}

const board = new Board(boardEl, {
  play(move) {
    if (finishing) return "Finishing the game…";
    const before = saved.game;
    const error = commit(move);
    if (error) return error;
    update();
    const stuckNow = afterMove();
    const moveText = describe(move, before, saved.game);
    announce(stuckNow ? `${moveText} ${describeStuckMessage(canUndo(saved.game))}` : moveText);
    return null;
  },
  announce,
});

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function update(): void {
  const { state } = saved.game;
  board.render(state);
  movesEl.textContent = String(state.moves);
  scoreEl.textContent = String(state.score);
  dealEl.textContent = `#${state.seed} · ${MODE_NAMES[modeOf(state)]}`;
  undoButton.disabled = !canUndo(saved.game) || finishing;
  persist();
  showTime();
}

function syncStuckNotice(): boolean {
  if (finishing || saved.won) {
    stuckNotice.hide();
    return false;
  }
  const stuck = isStuck(saved.game.state);
  return stuckNotice.sync({
    stuck,
    canUndo: canUndo(saved.game),
    canRestart: saved.game.state.moves > 0,
  });
}

function afterMove(): boolean {
  const { state } = saved.game;
  if (variantOf(state).isWon(state)) {
    stuckNotice.reset();
    if (!saved.won) {
      syncClock();
      saved = { ...saved, won: true };
      stats = recordWin(stats, modeOf(state), state.moves, saved.elapsedMs);
      saveStats(stats);
      persist();
    }
    const score = settings.showScore ? `, scoring ${state.score}` : "";
    winText.textContent = `${MODE_NAMES[modeOf(state)]} deal #${state.seed}, in ${state.moves} moves and ${formatDuration(saved.elapsedMs)}${score}.`;
    winDialog.showModal();
    return false;
  } else if (variantOf(state).canAutoComplete(state)) {
    stuckNotice.hide();
    void finish();
    return false;
  }
  return syncStuckNotice();
}

/** Play the rest of a won game to the foundations, one card at a time. */
async function finish(): Promise<void> {
  finishing = true;
  announce("Finishing the game.");
  for (const move of variantOf(saved.game.state).autoCompleteMoves(saved.game.state)) {
    if (commit(move)) break;
    update();
    await new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : 90));
  }
  finishing = false;
  update();
  afterMove();
}

/** Start a deal, giving up the current one (which ends a win streak if it was in play). */
function startGame(ref: DealRef, message: string): void {
  stuckNotice.reset();
  syncClock();
  if (saved.counted && !saved.won) {
    stats = recordAbandoned(stats, modeOf(saved.game.state));
    saveStats(stats);
  }
  saved = fresh(ref);
  showDealInUrl();
  persist();
  // A waiting update loads now, between games: the page reloads into this deal.
  if (updates.waiting()) return updates.apply();
  update();
  const stuckNow = syncStuckNotice();
  announce(stuckNow ? `${message} ${describeStuckMessage(canUndo(saved.game))}` : message);
}

const describeDeal = (ref: DealRef) => `${MODE_NAMES[modeOf({ variant: ref.game, drawCount: ref.drawCount, suits: ref.suits })]}, number ${ref.seed}`;

function startNew(): void {
  const ref = settingsDeal(randomSeed());
  startGame(ref, `New deal: ${describeDeal(ref)}.`);
}

function restart(): void {
  const ref = dealOf(saved.game.state);
  startGame(ref, `Restarted ${describeDeal(ref)}.`);
}

function playDeal(seed: number): void {
  const ref = settingsDeal(seed);
  startGame(ref, `Playing ${describeDeal(ref)}.`);
}

/** Do `action` now if nothing is lost, otherwise ask first. */
let confirmed: (() => void) | null = null;
function confirmThen(title: string, actionLabel: string, action: () => void): void {
  if (!saved.counted || saved.won) return action();
  $<HTMLElement>("#confirm-new-title").textContent = title;
  $<HTMLButtonElement>("#confirm-action").textContent = actionLabel;
  confirmed = action;
  confirmNew.returnValue = "";
  confirmNew.showModal();
}

function requestNew(): void {
  confirmThen("Start a new deal?", "New deal", startNew);
}

async function shareDeal(): Promise<void> {
  const ref = dealOf(saved.game.state);
  const url = `${location.origin}${location.pathname}?${dealQuery(ref)}`;
  const text = `Try this deal in Patience: ${describeDeal(ref)}.`;
  // Web Share isn't everywhere (desktop Firefox): fall back to copying the link.
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "Patience", text, url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    announce("Link to this deal copied.");
  } catch {
    announce("Couldn't copy the link. The address bar shows this deal's link.");
  }
}

function doUndo(): void {
  if (finishing || !canUndo(saved.game)) return;
  saved = { ...saved, game: undo(saved.game) };
  update();
  syncStuckNotice();
  announce("Undone.");
}

// ---- toolbar, menu and dialogs ----

const menu = $<HTMLElement>("#menu");
const menuButton = $<HTMLButtonElement>("#menu-button");
const positionMenu = () => {
  const bottom = menuButton.getBoundingClientRect().bottom;
  menu.style.setProperty("--menu-top", `${Math.ceil(bottom + 6)}px`);
};
menu.addEventListener("beforetoggle", (e) => {
  if ((e as ToggleEvent).newState === "open") positionMenu();
});
const closeMenu = () => {
  if (Object.hasOwn(HTMLElement.prototype, "popover")) menu.hidePopover();
  else menu.hidden = true;
};
const openFromMenu = (dialog: HTMLDialogElement, before?: () => void) => () => {
  closeMenu();
  before?.();
  dialog.showModal();
};

undoButton.addEventListener("click", doUndo);
newButton.addEventListener("click", requestNew);
$<HTMLButtonElement>("#menu-help").addEventListener("click", openFromMenu(helpDialog));
$<HTMLButtonElement>("#menu-restart").addEventListener("click", () => {
  closeMenu();
  confirmThen("Restart this deal?", "Restart", restart);
});
$<HTMLButtonElement>("#menu-share").addEventListener("click", () => {
  closeMenu();
  void shareDeal();
});
const playDealDialog = $<HTMLDialogElement>("#play-deal");
const dealInput = $<HTMLInputElement>("#deal-number");
$<HTMLButtonElement>("#menu-play-deal").addEventListener(
  "click",
  openFromMenu(playDealDialog, () => {
    dealInput.value = "";
    dealInput.setCustomValidity("");
    playDealDialog.returnValue = "";
    $<HTMLElement>("#play-deal-mode").textContent = MODE_NAMES[modeOf({ variant: settings.game, drawCount: settings.drawCount, suits: settings.spiderSuits })];
  }),
);
dealInput.addEventListener("input", () => {
  dealInput.setCustomValidity(dealInput.value.trim() === "" || parseDealNumber(dealInput.value) !== null ? "" : "Enter a whole number from 0 to 4294967295.");
});
playDealDialog.addEventListener("close", () => {
  const seed = parseDealNumber(dealInput.value);
  if (playDealDialog.returnValue !== "play" || seed === null) return;
  confirmThen(`Play deal #${seed}?`, "Play it", () => playDeal(seed));
});
$<HTMLButtonElement>("#menu-stats").addEventListener("click", openFromMenu(statsDialog, () => renderStats(statsDialog, stats, modeOf(saved.game.state))));
$<HTMLButtonElement>("#menu-settings").addEventListener("click", openFromMenu(settingsDialog));
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  // Popover is Baseline newly available: without it, toggle the menu by hand.
  menu.hidden = true;
  menuButton.addEventListener("click", () => {
    positionMenu();
    menu.hidden = !menu.hidden;
  });
}

confirmNew.addEventListener("close", () => {
  const action = confirmed;
  confirmed = null;
  if (confirmNew.returnValue === "go") action?.();
});
winDialog.addEventListener("close", () => {
  if (winDialog.returnValue === "new") startNew();
  else if (winDialog.returnValue === "replay") restart();
});

bindSettings(settingsDialog, settings, (next) => {
  const nextMode = modeOf({ variant: next.game, drawCount: next.drawCount, suits: next.spiderSuits });
  const modeChanged = nextMode !== modeOf({ variant: settings.game, drawCount: settings.drawCount, suits: settings.spiderSuits });
  settings = next;
  saveSettings(settings);
  applyTheme(settings.theme);
  board.setLeftHanded(settings.leftHanded);
  showExtras();
  showTime();
  if (!modeChanged || nextMode === modeOf(saved.game.state)) return;
  // An untouched deal is simply replaced; a game in progress keeps going.
  if (!saved.counted) startNew();
  else announce(`${MODE_NAMES[nextMode]} starts with your next deal.`);
});

$<HTMLButtonElement>("#theme-toggle").addEventListener("click", () => {
  settings = { ...settings, theme: toggledTheme(settings.theme) };
  saveSettings(settings);
  applyTheme(settings.theme);
  fillSettings(settingsDialog, settings);
});

// Another tab changed the settings: follow its theme (MWG: keep tabs in sync).
addEventListener("storage", (e) => {
  if (e.key !== KEYS.settings) return;
  const next = loadSettings();
  if (next.theme === settings.theme) return;
  settings = { ...settings, theme: next.theme };
  applyTheme(settings.theme);
  fillSettings(settingsDialog, settings);
});

document.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || document.querySelector("dialog[open]")) return;
  const mod = e.ctrlKey || e.metaKey;
  if ((e.key === "z" && mod && !e.shiftKey) || (e.key === "u" && !mod)) {
    e.preventDefault();
    doUndo();
  } else if (e.key === "n" && !mod && !e.altKey) {
    e.preventDefault();
    requestNew();
  }
});
document.addEventListener("visibilitychange", persist);
addEventListener("pagehide", persist);

const stuckNotice = setUpStuckNotice({
  onUndo: doUndo,
  onRestart: restart,
  onNewDeal: startNew,
});
const updates = setUpUpdates({ onNewDeal: requestNew, announce });

// Re-sync stuck notice after any modal dialog closes (in case stuck triggered while a dialog was open).
for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog")) {
  dialog.addEventListener("close", () => {
    if (!document.querySelector("dialog[open]")) syncStuckNotice();
  });
}

applyTheme(settings.theme);
board.setLeftHanded(settings.leftHanded);
showExtras();
showDealInUrl();
update();
const stuckOnLoad = syncStuckNotice();
if (saved.game.state.moves > 0) {
  const resumed = `Resumed deal ${saved.game.state.seed}.`;
  announce(stuckOnLoad ? `${resumed} ${describeStuckMessage(canUndo(saved.game))}` : resumed);
} else if (stuckOnLoad) {
  announce(describeStuckMessage(canUndo(saved.game)));
}
