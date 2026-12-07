import { TERRITORY } from "../core/world/defs";
import type { World } from "../core/world/World";
import { iconImg } from "./icons";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface PanelAction {
  label: string;
  onClick: () => void;
  enabled?: boolean;
  danger?: boolean;
  /** Bau-Knopf mit Bild: Icon-Schlüssel, Name und Kosten (Ware → Anzahl). Ohne Icon bleibt es bei label. */
  icon?: string;
  name?: string;
  cost?: [ware: string, count: number, name: string][];
}

/** Eine Ware in der Lageranzeige. */
export interface StockItem {
  icon: string;
  name: string;
  count: number;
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

  private lastStockKey = "";

  /** Lageranzeige als Kacheln (Icon + Anzahl, Name beim Darüberfahren); auf dem Handy eingeklappt, Antippen des Titels klappt sie auf und zu. */
  showStock(title: string, groups: { heading?: string; items: StockItem[] }[]): void {
    const key = JSON.stringify([title, groups, this.stockCollapsed]);
    if (key === this.lastStockKey) return;
    this.lastStockKey = key;
    const titleEl = document.createElement("div");
    titleEl.className = "title";
    titleEl.textContent = `${title} ${this.stockCollapsed ? "▸" : "▾"}`;
    titleEl.addEventListener("click", () => {
      this.stockCollapsed = !this.stockCollapsed;
      this.showStock(title, groups);
    });
    const parts: HTMLElement[] = [titleEl];
    if (!this.stockCollapsed) {
      for (const g of groups) {
        if (!g.items.length) continue;
        if (g.heading) {
          const h = document.createElement("div");
          h.className = "stock-heading";
          h.textContent = g.heading;
          parts.push(h);
        }
        const grid = document.createElement("div");
        grid.className = "stock-grid";
        for (const it of g.items) {
          const img = iconImg(it.icon, 26, it.name);
          if (!img) {
            parts.push(row(it.name, String(it.count)));
            continue;
          }
          const tile = document.createElement("div");
          tile.className = "stock-tile";
          tile.title = it.name;
          const n = document.createElement("span");
          n.textContent = String(it.count);
          tile.append(img, n);
          grid.append(tile);
        }
        if (grid.childElementCount) parts.push(grid);
      }
    }
    this.stock.replaceChildren(...parts);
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
  const img = a.icon ? iconImg(a.icon, 48, a.name ?? a.label) : null;
  if (img) {
    // Bau-Knopf: Bild, Name, Kosten als kleine Waren-Icons
    btn.className = "build";
    const text = document.createElement("span");
    text.className = "build-text";
    const name = document.createElement("span");
    name.className = "build-name";
    name.textContent = a.name ?? a.label;
    const cost = document.createElement("span");
    cost.className = "build-cost";
    for (const [ware, n, wareName] of a.cost ?? []) {
      const c = document.createElement("span");
      c.title = wareName;
      const ci = iconImg(`ware_${ware}_icon`, 18, wareName);
      if (ci) c.append(String(n), ci);
      else c.textContent = `${n} ${wareName}`;
      cost.append(c);
    }
    text.append(name, cost);
    btn.append(img, text);
    btn.title = a.label;
  } else {
    btn.textContent = a.label;
  }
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
