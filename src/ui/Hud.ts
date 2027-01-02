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
  /** Bau-Knöpfe: Reiter im Baumenü (z. B. "Nahrung"). */
  category?: string;
  /** Kleiner Symbolknopf (SVG-Symbol aus index.html, z. B. "i-flag"); sitzt im Baumenü neben den Reitern. */
  symbol?: string;
  /** Tooltip und Vorlesetext für Symbolknöpfe. */
  title?: string;
}

/** Reihenfolge der Reiter im Baumenü. */
const CATEGORY_ORDER = ["Baustoffe", "Nahrung", "Metall", "Luxus", "Land"];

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
  /** Bild neben dem Titel (Icon-Schlüssel, z. B. building_sawmill_icon). */
  icon?: string;
  /** Feld ist ausgewählt: Knopf „X“ zum Schließen zeigen. */
  closable?: boolean;
  /** Fortschrittsbalken 0..1 unter den Zeilen (Baustelle). */
  progress?: number;
  rows: [string, string][];
  actions?: PanelAction[];
  /** Text, wenn es keine Zeilen gibt. */
  hint?: string;
  /** Zusatzbereich im Debugmodus. */
  debug?: { rows: [string, string][]; actions: PanelAction[] };
}

/** Die HTML-Oberfläche über dem Spielfeld. Kennt keine Spiellogik, nur Inhalte. */
export class Hud {
  private readonly info = $<HTMLDivElement>("info");
  private readonly infoTitle = $<HTMLDivElement>("info-title");
  /** Wird beim Knopf „X“ im Infofeld aufgerufen (Auswahl aufheben). */
  onClose: (() => void) | null = null;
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
  /** Gewählter Reiter im Baumenü (bleibt beim Wechsel des Feldes erhalten). */
  private category = CATEGORY_ORDER[0];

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
  private stockCollapsed = window.matchMedia("(max-width: 700px), (max-height: 500px)").matches;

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
        if (btn.dataset.tab) {
          this.category = btn.dataset.tab;
          this.applyCategory();
          return;
        }
        this.handlers[Number(btn.dataset.index)]?.();
      });
    }
  }

  showPanel(content: PanelContent): void {
    // Zeilen und Buttons getrennt nur bei Änderung neu aufbauen:
    // Zahlen dürfen sich laufend ändern, Buttons sollen beim Antippen nicht verschwinden
    const progress = content.progress === undefined ? undefined : Math.round(content.progress * 100);
    this.info.classList.toggle("empty", content.id === "none");
    const rowsKey = JSON.stringify([content.id, content.title, content.icon, content.closable, progress, content.rows, content.hint, content.debug?.rows]);
    if (rowsKey !== this.lastRowsKey) {
      this.lastRowsKey = rowsKey;
      const img = content.icon ? iconImg(content.icon, 56, content.title) : null;
      const text = document.createElement("span");
      text.textContent = content.title;
      text.className = "title-text";
      const head: HTMLElement[] = img ? [img, text] : [text];
      if (content.closable) {
        const close = document.createElement("button");
        close.className = "close";
        close.title = "Schließen (Esc)";
        close.setAttribute("aria-label", "Schließen");
        close.textContent = "✕";
        close.addEventListener("click", (e) => {
          e.stopPropagation();
          close.blur();
          this.onClose?.();
        });
        head.push(close);
      }
      this.infoTitle.replaceChildren(...head);
      this.infoTitle.classList.toggle("with-icon", !!img);
      if (content.rows.length === 0) this.infoRows.textContent = content.hint ?? "";
      else this.infoRows.replaceChildren(...content.rows.map(([k, v]) => row(k, v)));
      if (progress !== undefined) {
        const bar = document.createElement("div");
        bar.className = "progress";
        bar.title = `${progress} %`;
        const fill = document.createElement("i");
        fill.style.width = `${progress}%`;
        bar.append(fill);
        this.infoRows.append(bar);
      }
      this.debugBox.classList.toggle("hidden", !content.debug);
      if (content.debug) this.debugRows.replaceChildren(...content.debug.rows.map(([k, v]) => row(k, v)));
    }
    const label = (a: PanelAction) => [a.label, a.enabled, a.danger, a.category];
    const actionsKey = JSON.stringify([content.id, content.actions?.map(label), content.debug?.actions.map(label)]);
    if (actionsKey !== this.lastActionsKey) {
      this.lastActionsKey = actionsKey;
      const actions = content.actions ?? [];
      const buttons = actions.map((a, i) => button(a, i));
      // Baumenü: Reiter, sobald die Bau-Knöpfe aus mehr als einer Kategorie kommen
      const cats = CATEGORY_ORDER.filter((c) => actions.some((a) => a.category === c));
      const parts: HTMLElement[] = [];
      const symbols = buttons.filter((b) => b.classList.contains("symbol"));
      if (cats.length > 1) {
        const tabs = document.createElement("div");
        tabs.className = "tabs";
        for (const c of cats) {
          const t = document.createElement("button");
          t.className = "tab";
          t.dataset.tab = c;
          t.textContent = c;
          tabs.append(t);
        }
        // Symbolknöpfe (Flagge) ans Ende der Reiterzeile
        tabs.append(...symbols);
        parts.push(tabs);
      }
      this.infoActions.replaceChildren(...parts, ...buttons.filter((b) => cats.length <= 1 || !symbols.includes(b)));
      const offset = actions.length;
      this.debugActions.replaceChildren(...(content.debug?.actions ?? []).map((a, i) => button(a, offset + i)));
      this.applyCategory();
    }
    // Die Klick-Funktionen immer aktualisieren, auch wenn die Buttons bleiben
    this.handlers = [...(content.actions ?? []), ...(content.debug?.actions ?? [])].map((a) => a.onClick);
  }

  /** Nur die Bau-Knöpfe des gewählten Reiters zeigen (fehlt er hier, den ersten vorhandenen). */
  private applyCategory(): void {
    const tabs = [...this.infoActions.querySelectorAll<HTMLButtonElement>("button.tab")];
    if (!tabs.length) return;
    if (!tabs.some((t) => t.dataset.tab === this.category)) this.category = tabs[0].dataset.tab!;
    for (const t of tabs) t.classList.toggle("on", t.dataset.tab === this.category);
    for (const b of this.infoActions.querySelectorAll<HTMLButtonElement>(":scope > button[data-cat]")) {
      b.classList.toggle("hidden", b.dataset.cat !== this.category);
    }
  }

  private handlers: (() => void)[] = [];

  private lastStockKey = "";

  /** Lageranzeige als Kacheln (Icon + Anzahl, Name beim Darüberfahren); auf dem Handy eingeklappt, Antippen des Titels klappt sie auf und zu. */
  showStock(title: string, groups: { heading?: string; items: StockItem[] }[], subtitle = ""): void {
    const key = JSON.stringify([title, subtitle, groups, this.stockCollapsed]);
    if (key === this.lastStockKey) return;
    this.lastStockKey = key;
    const titleEl = document.createElement("div");
    titleEl.className = "title";
    const sub = document.createElement("span");
    sub.className = "sub";
    sub.textContent = subtitle ? ` · ${subtitle}` : "";
    titleEl.append(title, sub, ` ${this.stockCollapsed ? "▸" : "▾"}`);
    titleEl.addEventListener("click", () => {
      this.stockCollapsed = !this.stockCollapsed;
      this.showStock(title, groups, subtitle);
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

function button(a: PanelAction, index: number): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.dataset.index = String(index);
  if (a.symbol) {
    // kleiner Symbolknopf (z. B. Flagge)
    btn.className = "symbol";
    btn.title = a.title ?? a.label;
    btn.setAttribute("aria-label", a.title ?? a.label);
    btn.innerHTML = `<svg><use href="#${a.symbol}" /></svg><span>${a.label}</span>`;
    btn.disabled = a.enabled === false;
    return btn;
  }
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
  if (a.category) btn.dataset.cat = a.category;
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
