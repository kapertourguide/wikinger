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
}

/** Die HTML-Oberfläche über dem Spielfeld. Kennt keine Spiellogik, nur Inhalte. */
export class Hud {
  private readonly infoTitle = $<HTMLDivElement>("info-title");
  private readonly infoRows = $<HTMLDivElement>("info-rows");
  private readonly infoActions = $<HTMLDivElement>("info-actions");
  private readonly stats = $<HTMLDivElement>("stats");
  private readonly stock = $<HTMLDivElement>("stock");
  private readonly banner = $<HTMLDivElement>("mode-banner");
  private readonly bannerText = $<HTMLSpanElement>("mode-text");
  private readonly toastEl = $<HTMLDivElement>("toast");
  private toastTimer = 0;
  private lastPanelKey = "";

  readonly btnZoomIn = $<HTMLButtonElement>("btn-zoom-in");
  readonly btnZoomOut = $<HTMLButtonElement>("btn-zoom-out");
  readonly btnGrid = $<HTMLButtonElement>("btn-grid");
  readonly btnSpots = $<HTMLButtonElement>("btn-spots");
  readonly btnSpeed = $<HTMLButtonElement>("btn-speed");
  readonly btnNew = $<HTMLButtonElement>("btn-new");
  readonly btnModeCancel = $<HTMLButtonElement>("btn-mode-cancel");
  readonly btnModeConfirm = $<HTMLButtonElement>("btn-mode-confirm");
  private stockCollapsed = window.matchMedia("(max-width: 700px)").matches;

  constructor() {
    // Nach einem Klick den Fokus abgeben, sonst löst die Leertaste (Pause) den Button erneut aus
    document.getElementById("hud")!.addEventListener("click", (e) => {
      if (e.target instanceof HTMLButtonElement) e.target.blur();
    });
  }

  showPanel(content: PanelContent): void {
    // Nur neu aufbauen, wenn sich etwas geändert hat (sonst flackern Buttons beim Tippen)
    const key = JSON.stringify([content.id, content.title, content.rows, content.hint, content.actions?.map((a) => [a.label, a.enabled])]);
    if (key === this.lastPanelKey) return;
    this.lastPanelKey = key;

    this.infoTitle.textContent = content.title;
    if (content.rows.length === 0) {
      this.infoRows.textContent = content.hint ?? "";
    } else {
      this.infoRows.replaceChildren(...content.rows.map(([k, v]) => row(k, v)));
    }
    this.infoActions.replaceChildren(
      ...(content.actions ?? []).map((a) => {
        const btn = document.createElement("button");
        btn.textContent = a.label;
        btn.disabled = a.enabled === false;
        if (a.danger) btn.className = "danger";
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          a.onClick();
        });
        return btn;
      }),
    );
  }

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
