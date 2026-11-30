/** The statistics and settings dialogs. */
import type { ModeStats, Settings, Stats, Theme } from "../core/records.js";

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

export function renderStats(dialog: HTMLDialogElement, stats: Stats): void {
  const body = dialog.querySelector("tbody");
  if (!body) return;
  body.replaceChildren(
    ...ROWS.map(([label, value]) => {
      const tr = document.createElement("tr");
      const th = Object.assign(document.createElement("th"), { scope: "row", textContent: label });
      tr.append(th, Object.assign(document.createElement("td"), { textContent: value(stats.draw1) }), Object.assign(document.createElement("td"), { textContent: value(stats.draw3) }));
      return tr;
    }),
  );
}

export function applyTheme(theme: Theme): void {
  if (theme === "system") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = theme;
}

/** Fill the settings form from `settings`, and report every change. */
export function bindSettings(dialog: HTMLDialogElement, settings: Settings, onChange: (next: Settings) => void): void {
  const form = dialog.querySelector("form");
  if (!form) return;
  const set = (name: string, value: string) => {
    const input = form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };
  set("draw", String(settings.drawCount));
  set("theme", settings.theme);
  for (const [name, on] of [["left-handed", settings.leftHanded], ["show-score", settings.showScore], ["show-timer", settings.showTimer]] as const) {
    const box = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (box) box.checked = on;
  }

  form.addEventListener("change", () => {
    const data = new FormData(form);
    const theme = data.get("theme");
    onChange({
      version: 1,
      drawCount: data.get("draw") === "3" ? 3 : 1,
      theme: theme === "light" || theme === "dark" ? theme : "system",
      leftHanded: data.get("left-handed") === "on",
      showScore: data.get("show-score") === "on",
      showTimer: data.get("show-timer") === "on",
    });
  });
}
