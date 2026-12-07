import { MAP_SIZES, type MatchOptions } from "../core/match";
import { AI_LEVEL_NAMES, PLAYER_NAMES, type AiLevel } from "../core/world/defs";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STORE_KEY = "wikinger-siedler:newgame";

const SIZE_NAMES: Record<number, string> = { 96: "klein", 128: "mittel", 160: "groß", 192: "riesig" };

interface Callbacks {
  start: (opts: MatchOptions) => void;
  /** Letztes Spiel fortsetzen; null, wenn es keins gibt. */
  continueLast: (() => void) | null;
  setPaused: (p: boolean) => void;
}

/** Fenster „Neue Partie“: Gegner, Stärke, Kartengröße und Startwert wählen. */
export class NewGameDialog {
  private readonly root = $<HTMLDivElement>("newgame");
  private opponents = 2;
  private level: AiLevel = "normal";
  private size = 128;
  private cancelable = true;

  constructor(private readonly cb: Callbacks) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
      if (saved) {
        if ([0, 1, 2, 3].includes(saved.opponents)) this.opponents = saved.opponents;
        if (saved.level in AI_LEVEL_NAMES) this.level = saved.level;
        if ([96, ...MAP_SIZES].includes(saved.size)) this.size = saved.size;
      }
    } catch {
      // ohne Speicher: Standardwerte
    }
    $<HTMLButtonElement>("ng-start").addEventListener("click", () => this.start());
    $<HTMLButtonElement>("ng-cancel").addEventListener("click", () => this.close());
    $<HTMLButtonElement>("ng-continue").addEventListener("click", () => {
      this.close(true);
      this.cb.continueLast?.();
    });
    $<HTMLInputElement>("ng-seed").addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.start();
      e.stopPropagation(); // Tasten nicht ans Spiel weitergeben
    });
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root && this.cancelable) this.close();
    });
    this.render();
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  /** Öffnen; `cancelable = false` beim ersten Start (es gibt noch kein Spiel zum Zurückkehren). */
  open(cancelable = true): void {
    this.cancelable = cancelable;
    $<HTMLButtonElement>("ng-cancel").classList.toggle("hidden", !cancelable);
    $<HTMLButtonElement>("ng-continue").classList.toggle("hidden", !this.cb.continueLast);
    this.render();
    this.root.classList.remove("hidden");
    this.cb.setPaused(true);
  }

  close(force = false): void {
    if (!this.cancelable && !force) return;
    this.root.classList.add("hidden");
    this.cb.setPaused(false);
  }

  private start(): void {
    const raw = $<HTMLInputElement>("ng-seed").value.trim();
    const seed = /^\d+$/.test(raw) ? Number(raw) : Math.floor(Math.random() * 1_000_000);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ opponents: this.opponents, level: this.level, size: this.size }));
    } catch {
      // egal
    }
    this.close(true);
    this.cb.start({ size: this.size, seed, opponents: this.opponents, level: this.level });
  }

  private render(): void {
    const choices = <T>(id: string, list: [T, string][], current: T, set: (v: T) => void) => {
      const box = $<HTMLDivElement>(id);
      box.replaceChildren(
        ...list.map(([v, label]) => {
          const b = document.createElement("button");
          b.textContent = label;
          b.classList.toggle("active", v === current);
          b.addEventListener("click", () => {
            set(v);
            this.render();
          });
          return b;
        }),
      );
    };
    choices<number>(
      "ng-opponents",
      [
        [0, "keine"],
        [1, "1"],
        [2, "2"],
        [3, "3"],
      ],
      this.opponents,
      (v) => (this.opponents = v),
    );
    choices<AiLevel>(
      "ng-level",
      (Object.keys(AI_LEVEL_NAMES) as AiLevel[]).map((l) => [l, AI_LEVEL_NAMES[l]]),
      this.level,
      (v) => (this.level = v),
    );
    choices<number>(
      "ng-size",
      [96, ...MAP_SIZES].map((s) => [s, `${SIZE_NAMES[s]} (${s})`]),
      this.size,
      (v) => (this.size = v),
    );
    $<HTMLDivElement>("ng-level").parentElement!.classList.toggle("hidden", this.opponents === 0);
    const names = PLAYER_NAMES.slice(1, 1 + this.opponents).join(", ");
    $<HTMLDivElement>("ng-note").textContent =
      this.opponents === 0
        ? "Freies Spiel: keine Gegner. Gewonnen hast du, wenn dir die Hälfte des Landes gehört."
        : `Gegen ${names}. Wem zuerst die Hälfte des Landes gehört, gewinnt. ` +
          `Ist kaum noch Land frei und ändert sich 10 Minuten lang an keinem Gebiet etwas, gewinnt das größte Reich.`;
  }
}
