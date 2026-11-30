/** App glue: the saved game, the toolbar, the dialogs, stats, settings, and auto-complete. */
import { cardName } from "./core/cards.js";
import { type Game, canUndo, newGame, play, undo } from "./core/history.js";
import { type Move, type VariantId, pile } from "./core/table.js";
import { VARIANTS, variantOf } from "./core/variants.js";
import { MODE_NAMES, type SavedGame, type Settings, modeOf, recordAbandoned, recordPlayed, recordWin } from "./core/records.js";
import { randomSeed } from "./core/rng.js";
import { Board, pileName } from "./ui/board.js";
import { applyTheme, bindSettings, fillSettings, formatDuration, renderStats, toggledTheme } from "./ui/panels.js";
import { KEYS, loadGame, loadSettings, loadStats, saveGame, saveSettings, saveStats } from "./ui/storage.js";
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

function fresh(seed: number, game: VariantId = settings.game): SavedGame {
  const options = { drawCount: settings.drawCount, suits: settings.spiderSuits };
  return { version: 1, game: newGame(game, seed, options), elapsedMs: 0, counted: false, won: false };
}

/** `?game=freecell` picks the game for a linked deal, if it's one we have. */
function gameFromUrl(params: URLSearchParams): VariantId | null {
  const game = params.get("game");
  return game !== null && Object.hasOwn(VARIANTS, game) && VARIANTS[game as VariantId] ? (game as VariantId) : null;
}

/** Resume the saved game, unless the URL asks for a particular deal or a new one. */
function startingGame(): SavedGame {
  const params = new URLSearchParams(location.search);
  const previous = loadGame();
  const raw = params.get("deal");
  const wanted = raw === null ? NaN : Number(raw);
  const deal = Number.isInteger(wanted) && wanted >= 0 && wanted <= 0xffffffff ? wanted : null;
  const game = gameFromUrl(params);
  const wantsNew =
    params.has("new") ||
    (deal !== null && previous?.game.state.seed !== deal) ||
    (game !== null && previous?.game.state.variant !== game);
  if (previous && !wantsNew && !previous.won) return previous;
  if (previous?.counted && !previous.won) {
    stats = recordAbandoned(stats, modeOf(previous.game.state));
    saveStats(stats);
  }
  if (params.has("new")) history.replaceState(null, "", location.pathname);
  return fresh(deal ?? randomSeed(), game ?? settings.game);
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
    announce(describe(move, before, saved.game));
    afterMove();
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

function afterMove(): void {
  const { state } = saved.game;
  if (variantOf(state).isWon(state)) {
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
  } else if (variantOf(state).canAutoComplete(state)) {
    void finish();
  }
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

function startNew(): void {
  syncClock();
  if (saved.counted && !saved.won) {
    stats = recordAbandoned(stats, modeOf(saved.game.state));
    saveStats(stats);
  }
  saved = fresh(randomSeed());
  history.replaceState(null, "", location.pathname);
  persist();
  // A waiting update loads now, between games: the page reloads into the new deal.
  if (updates.waiting()) return updates.apply();
  update();
  announce(`New deal: ${MODE_NAMES[modeOf(saved.game.state)]}, number ${saved.game.state.seed}.`);
}

function requestNew(): void {
  if (!saved.counted || saved.won) return startNew();
  confirmNew.returnValue = "";
  confirmNew.showModal();
}

function doUndo(): void {
  if (finishing || !canUndo(saved.game)) return;
  saved = { ...saved, game: undo(saved.game) };
  update();
  announce("Undone.");
}

// ---- toolbar, menu and dialogs ----

const menu = $<HTMLElement>("#menu");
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
$<HTMLButtonElement>("#menu-stats").addEventListener("click", openFromMenu(statsDialog, () => renderStats(statsDialog, stats, modeOf(saved.game.state))));
$<HTMLButtonElement>("#menu-settings").addEventListener("click", openFromMenu(settingsDialog));
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  // Popover is Baseline newly available: without it, toggle the menu by hand.
  menu.hidden = true;
  $<HTMLButtonElement>("#menu-button").addEventListener("click", () => (menu.hidden = !menu.hidden));
}

confirmNew.addEventListener("close", () => {
  if (confirmNew.returnValue === "new") startNew();
});
winDialog.addEventListener("close", () => {
  if (winDialog.returnValue === "new") startNew();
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

const updates = setUpUpdates({ onNewDeal: requestNew, announce });

applyTheme(settings.theme);
board.setLeftHanded(settings.leftHanded);
showExtras();
update();
if (saved.game.state.moves > 0) announce(`Resumed deal ${saved.game.state.seed}.`);
