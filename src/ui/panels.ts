/** The statistics and settings dialogs. */
import { MODE_KEYS, MODE_NAMES, type ModeKey, type ModeStats, type Settings, type Stats, type Theme, statsFor } from "../core/records.js";

export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const percent = (m: ModeStats) => (m.played ? `${Math.round((m.won / m.played) * 100)}%` : "–");

const ROWS: [string, (m: ModeStats) => string][] = [
  ["Played", (m) => String(m.played)],
  ["Won", (m) => String(m.won)],
  ["Win rate", percent],
  ["Current streak", (m) => String(m.streak)],
  ["Best streak", (m) => String(m.bestStreak)],
  ["Fewest moves", (m) => (m.fewestMoves === null ? "–" : String(m.fewestMoves))],
  ["Fastest win", (m) => (m.fastestMs === null ? "–" : formatDuration(m.fastestMs))],
];

const cell = (tag: "th" | "td", text: string, scope?: "row" | "col") => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (scope) el.setAttribute("scope", scope);
  return el;
};

/** One column per game mode played so far, plus the current one. */
export function renderStats(dialog: HTMLDialogElement, stats: Stats, current: ModeKey): void {
  const head = dialog.querySelector("thead tr");
  const body = dialog.querySelector("tbody");
  if (!head || !body) return;
  const modes = MODE_KEYS.filter((k) => k === current || statsFor(stats, k).played > 0);
  head.replaceChildren(cell("td", ""), ...modes.map((k) => cell("th", MODE_NAMES[k], "col")));
  body.replaceChildren(
    ...ROWS.map(([label, value]) => {
      const tr = document.createElement("tr");
      tr.append(cell("th", label, "row"), ...modes.map((k) => cell("td", value(statsFor(stats, k)))));
      return tr;
    }),
  );
}

/** Pin or release the colour scheme through <meta name="color-scheme"> (MWG dark-mode-toggle). */
export function applyTheme(theme: Theme): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme === "system" ? "light dark" : theme;
}

const systemDark = matchMedia("(prefers-color-scheme: dark)");

/**
 * The toolbar toggle: switch to the opposite of what's on screen. If that
 * matches the device's own setting, go back to following the device rather
 * than pinning it (so the device's day/night switching keeps working).
 */
export function toggledTheme(current: Theme): Theme {
  const renderedDark = current === "dark" || (current === "system" && systemDark.matches);
  const target = renderedDark ? "light" : "dark";
  return target === (systemDark.matches ? "dark" : "light") ? "system" : target;
}

/** Put the form's controls in line with `settings` (after a change made elsewhere). */
export function fillSettings(dialog: HTMLDialogElement, settings: Settings): void {
  const form = dialog.querySelector("form");
  if (!form) return;
  const set = (name: string, value: string) => {
    const input = form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };
  set("game", settings.game);
  set("draw", String(settings.drawCount));
  set("suits", String(settings.spiderSuits));
  set("theme", settings.theme);
  for (const [name, on] of [["left-handed", settings.leftHanded], ["show-score", settings.showScore], ["show-timer", settings.showTimer]] as const) {
    const box = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (box) box.checked = on;
  }
}

/** Fill the settings form from `settings`, and report every change. */
export function bindSettings(dialog: HTMLDialogElement, settings: Settings, onChange: (next: Settings) => void): void {
  const form = dialog.querySelector("form");
  if (!form) return;
  fillSettings(dialog, settings);
  const showOptions = () => {
    const game = new FormData(form).get("game");
    form.querySelectorAll<HTMLElement>("[data-for-game]").forEach((el) => (el.hidden = el.dataset["forGame"] !== game));
  };
  showOptions();

  form.addEventListener("change", () => {
    showOptions();
    const data = new FormData(form);
    const theme = data.get("theme");
    const game = data.get("game");
    const suits = data.get("suits");
    onChange({
      version: 1,
      game: game === "freecell" || game === "spider" ? game : "klondike",
      drawCount: data.get("draw") === "3" ? 3 : 1,
      spiderSuits: suits === "2" ? 2 : suits === "4" ? 4 : 1,
      theme: theme === "light" || theme === "dark" ? theme : "system",
      leftHanded: data.get("left-handed") === "on",
      showScore: data.get("show-score") === "on",
      showTimer: data.get("show-timer") === "on",
    });
  });
}
