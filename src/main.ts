/** App glue: one game, the toolbar, the dialogs, and auto-complete. */
import { cardName } from "./core/cards.js";
import { type Game, canUndo, newGame, play, undo } from "./core/history.js";
import { type Move, autoCompleteMoves, canAutoComplete, isWon, pile } from "./core/klondike.js";
import { randomSeed } from "./core/rng.js";
import { Board, pileName } from "./ui/board.js";
import { setUpUpdates } from "./ui/updates.js";

const $ = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el;
};

const boardEl = $<HTMLElement>("#board");
const live = $<HTMLElement>("#live");
const movesEl = $<HTMLElement>("#moves");
const dealEl = $<HTMLElement>("#deal");
const undoButton = $<HTMLButtonElement>("#undo");
const newButton = $<HTMLButtonElement>("#new");
const confirmNew = $<HTMLDialogElement>("#confirm-new");
const winDialog = $<HTMLDialogElement>("#win");
const winText = $<HTMLElement>("#win-text");
const helpDialog = $<HTMLDialogElement>("#help");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let game: Game = newGame(seedFromUrl() ?? randomSeed());
let finishing = false;

function seedFromUrl(): number | null {
  const raw = new URLSearchParams(location.search).get("deal");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : null;
}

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

const board = new Board(boardEl, {
  play(move) {
    if (finishing) return "Finishing the game…";
    const result = play(game, move);
    if (!result.ok) return capitalise(result.error) + ".";
    const before = game;
    game = result.game;
    update();
    announce(describe(move, before, game));
    afterMove();
    return null;
  },
  announce,
});

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function update(): void {
  board.render(game.state);
  movesEl.textContent = String(game.state.moves);
  dealEl.textContent = `#${game.state.seed}`;
  undoButton.disabled = !canUndo(game) || finishing;
}

function afterMove(): void {
  if (isWon(game.state)) {
    winText.textContent = `Deal #${game.state.seed}, in ${game.state.moves} moves.`;
    winDialog.showModal();
  } else if (canAutoComplete(game.state)) {
    void finish();
  }
}

/** Play the rest of a won game to the foundations, one card at a time. */
async function finish(): Promise<void> {
  finishing = true;
  announce("Finishing the game.");
  for (const move of autoCompleteMoves(game.state)) {
    const result = play(game, move);
    if (!result.ok) break;
    game = result.game;
    update();
    await new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : 90));
  }
  finishing = false;
  update();
  afterMove();
}

function startNew(): void {
  // A waiting update loads now, between games, instead of mid-game.
  if (updates.waiting()) return updates.apply();
  game = newGame(randomSeed(), game.state.drawCount);
  history.replaceState(null, "", location.pathname);
  update();
  announce(`New deal, number ${game.state.seed}.`);
}

function requestNew(): void {
  if (game.state.moves === 0 || isWon(game.state)) return startNew();
  confirmNew.returnValue = "";
  confirmNew.showModal();
}

function doUndo(): void {
  if (finishing || !canUndo(game)) return;
  game = undo(game);
  update();
  announce("Undone.");
}

undoButton.addEventListener("click", doUndo);
$<HTMLButtonElement>("#help-button").addEventListener("click", () => helpDialog.showModal());
newButton.addEventListener("click", requestNew);
confirmNew.addEventListener("close", () => {
  if (confirmNew.returnValue === "new") startNew();
});
winDialog.addEventListener("close", () => {
  if (winDialog.returnValue === "new") startNew();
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

const updates = setUpUpdates({ onNewDeal: requestNew, announce });

update();
