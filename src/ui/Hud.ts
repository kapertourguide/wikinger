import { TERRITORY } from "../core/world/defs";
import type { World } from "../core/world/World";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface PanelAction {
  label: string;
  onClick: () => void;
  enabled?: boolean;
  danger?: boolean;
}

export interface PanelContent {
  /** Eindeutig für das Ausgewählte (z. B. "building:12"), damit Buttons immer zum richtigen Objekt gehören. */
  id: string;
  title: string;
  rows: [string, string][];
  actions?: PanelAction[];
  /** Text, wenn es keine Zeilen gibt. */
  hint?: string;
  /** Zusatzbereich im Debugmodus. */
  debug?: { rows: [string, string][]; actions: PanelAction[] };
}

/** Die HTML-Oberfläche über dem Spielfeld. Kennt keine Spiellogik, nur Inhalte. */
export class Hud {
  private readonly infoTitle = $<HTMLDivElement>("info-title");
  private readonly infoRows = $<HTMLDivElement>("info-rows");
  private readonly infoActions = $<HTMLDivElement>("info-actions");
  private readonly stats = $<HTMLDivElement>("stats-text");
  private readonly realms = $<HTMLDivElement>("realms");
  private readonly stock = $<HTMLDivElement>("stock");
  private readonly banner = $<HTMLDivElement>("mode-banner");
  private readonly bannerText = $<HTMLSpanElement>("mode-text");
  private readonly toastEl = $<HTMLDivElement>("toast");
  private toastTimer = 0;
  private readonly debugBox = $<HTMLDivElement>("info-debug");
  private readonly debugRows = $<HTMLDivElement>("info-debug-rows");
  private readonly debugActions = $<HTMLDivElement>("info-debug-actions");
  private lastRowsKey = "";
  private lastActionsKey = "";

  readonly btnZoomIn = $<HTMLButtonElement>("btn-zoom-in");
  readonly btnZoomOut = $<HTMLButtonElement>("btn-zoom-out");
  readonly btnGrid = $<HTMLButtonElement>("btn-grid");
  readonly btnSpots = $<HTMLButtonElement>("btn-spots");
  readonly btnSpeed = $<HTMLButtonElement>("btn-speed");
  readonly btnNew = $<HTMLButtonElement>("btn-new");
  readonly btnMenu = $<HTMLButtonElement>("btn-menu");
  readonly btnEconomy = $<HTMLButtonElement>("btn-economy");
  readonly btnModeCancel = $<HTMLButtonElement>("btn-mode-cancel");
  readonly btnModeConfirm = $<HTMLButtonElement>("btn-mode-confirm");
  private stockCollapsed = window.matchMedia("(max-width: 700px)").matches;

  constructor() {
    // Nach einem Klick den Fokus abgeben, sonst löst die Leertaste (Pause) den Button erneut aus
    document.getElementById("hud")!.addEventListener("click", (e) => {
      if (e.target instanceof HTMLButtonElement) e.target.blur();
    });
    // Ein Klick-Handler für alle Buttons im Infofeld; die Funktion kommt aus dem aktuellen Inhalt
    for (const box of [this.infoActions, this.debugActions]) {
      box.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest("button");
        if (!btn || btn.disabled) return;
        e.stopPropagation();
        this.handlers[Number(btn.dataset.index)]?.();
      });
    }
  }

  showPanel(content: PanelContent): void {
    // Zeilen und Buttons getrennt nur bei Änderung neu aufbauen:
    // Zahlen dürfen sich laufend ändern, Buttons sollen beim Antippen nicht verschwinden
    const rowsKey = JSON.stringify([content.id, content.title, content.rows, content.hint, content.debug?.rows]);
    if (rowsKey !== this.lastRowsKey) {
      this.lastRowsKey = rowsKey;
      this.infoTitle.textContent = content.title;
      if (content.rows.length === 0) this.infoRows.textContent = content.hint ?? "";
      else this.infoRows.replaceChildren(...content.rows.map(([k, v]) => row(k, v)));
      this.debugBox.classList.toggle("hidden", !content.debug);
      if (content.debug) this.debugRows.replaceChildren(...content.debug.rows.map(([k, v]) => row(k, v)));
    }
    const label = (a: PanelAction) => [a.label, a.enabled, a.danger];
    const actionsKey = JSON.stringify([content.id, content.actions?.map(label), content.debug?.actions.map(label)]);
    if (actionsKey !== this.lastActionsKey) {
      this.lastActionsKey = actionsKey;
      this.infoActions.replaceChildren(...(content.actions ?? []).map(button));
      this.debugActions.replaceChildren(...(content.debug?.actions ?? []).map(button));
    }
    // Die Klick-Funktionen immer aktualisieren, auch wenn die Buttons bleiben
    this.handlers = [...(content.actions ?? []), ...(content.debug?.actions ?? [])].map((a) => a.onClick);
    [...this.infoActions.children, ...this.debugActions.children].forEach((btn, i) => {
      (btn as HTMLButtonElement).dataset.index = String(i);
    });
  }

  private handlers: (() => void)[] = [];

  /** Lageranzeige; auf dem Handy eingeklappt, Antippen des Titels klappt sie auf und zu. */
  showStock(title: string, rows: [string, string][]): void {
    const titleEl = document.createElement("div");
    titleEl.className = "title";
    titleEl.textContent = `${title} ${this.stockCollapsed ? "▸" : "▾"}`;
    titleEl.addEventListener("click", () => {
      this.stockCollapsed = !this.stockCollapsed;
      this.showStock(title, rows);
    });
    this.stock.replaceChildren(titleEl, ...(this.stockCollapsed ? [] : rows.map(([k, v]) => row(k, v))));
  }

  showStats(text: string): void {
    this.stats.textContent = text;
  }

  /** Rangliste der Reiche nach Gebiet; im Debugmodus mit dem Plan der KI als Tooltip. */
  showRealms(world: World, plan: ((id: number) => string) | null): void {
    if (world.players.length < 2) {
      this.realms.replaceChildren();
      return;
    }
    const items = [...world.players]
      .sort((a, b) => b.land - a.land)
      .map((p) => {
        const span = document.createElement("span");
        span.className = p.id === 0 ? "realm me" : "realm";
        const dot = document.createElement("span");
        dot.className = "realm-dot";
        dot.style.background = `#${p.color.toString(16).padStart(6, "0")}`;
        span.append(dot, document.createTextNode(`${p.name} ${(world.landShare(p.id) * 100).toFixed(1)} %`));
        if (plan && p.ai) span.title = plan(p.id);
        return span;
      });
    // Stillstand ankündigen, sobald er absehbar wird
    const still = world.stalemateFor;
    if (world.winner === null && world.time >= TERRITORY.stalemateMinTime - 5 * 60_000 && still >= 5 * 60_000 && world.freeLandShare() <= TERRITORY.stalemateFreeShare) {
      const left = Math.max(0, TERRITORY.stalemateTime - still, TERRITORY.stalemateMinTime - world.time);
      const note = document.createElement("span");
      note.className = "stalemate";
      note.textContent = `Stillstand: in ${Math.ceil(left / 60_000)} min gewinnt das größte Reich`;
      items.push(note);
    }
    this.realms.replaceChildren(...items);
  }

  /** Hinweisleiste oben; mit `canConfirm` erscheint zusätzlich der Button „Bauen“. */
  setMode(text: string | null, canConfirm = false): void {
    this.banner.classList.toggle("hidden", text === null);
    if (text !== null) this.bannerText.textContent = text;
    this.btnModeConfirm.classList.toggle("hidden", !canConfirm);
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove("hidden");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add("hidden"), 2200);
  }

  setActive(btn: HTMLButtonElement, active: boolean): void {
    btn.classList.toggle("active", active);
  }
}

function button(a: PanelAction): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.textContent = a.label;
  btn.disabled = a.enabled === false;
  if (a.danger) btn.className = "danger";
  return btn;
}

function row(k: string, v: string): HTMLDivElement {
  const div = document.createElement("div");
  div.className = "row";
  const label = document.createElement("span");
  label.className = "label";
  label.textContent = k;
  const value = document.createElement("span");
  value.textContent = v;
  div.append(label, value);
  return div;
}
