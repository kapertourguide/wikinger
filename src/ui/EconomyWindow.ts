import { iconImg, wareIcon } from "./icons";
import { BUILDINGS, DEFAULT_DISTRIBUTION, MATERIAL_TYPES, STOCK_NAMES, WARE_PRIORITY, WARE_TYPES, stockTarget, type WareType } from "../core/world/defs";
import type { World } from "../core/world/World";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function move<T>(list: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (j < 0 || j >= list.length) return list;
  const copy = [...list];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

/**
 * Fenster „Wirtschaft“: Bestände aller Lager, Transport-Reihenfolge und Verteilung knapper Waren.
 * Änderungen wirken sofort auf die Spielwelt und werden mitgespeichert.
 */
export class EconomyWindow {
  private readonly root = $<HTMLDivElement>("economy");
  private readonly body = $<HTMLDivElement>("economy-body");
  private timer = 0;

  constructor(private readonly getWorld: () => World) {
    $<HTMLButtonElement>("btn-economy-close").addEventListener("click", () => this.close());
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  open(): void {
    this.root.classList.remove("hidden");
    this.render();
    // Bestände laufend aktualisieren, solange das Fenster offen ist
    this.timer = window.setInterval(() => this.renderStock(), 1000);
  }

  close(): void {
    this.root.classList.add("hidden");
    window.clearInterval(this.timer);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private render(): void {
    this.body.replaceChildren(this.stockSection(), this.transportSection(), this.distributionSection());
  }

  private renderStock(): void {
    const old = this.body.querySelector(".eco-stock");
    if (old) old.replaceWith(this.stockSection());
  }

  private stockSection(): HTMLElement {
    const w = this.getWorld();
    const sec = el("section", "eco-stock");
    const stores = w.warehouses();
    sec.append(el("h3", "", stores.length > 1 ? `Bestand in ${stores.length} Lagern` : "Bestand im Langhaus"));
    const table = el("table", "eco-table");
    const head = el("tr");
    head.append(el("th", "", "Ware"), el("th", "num", "Gesamt"));
    if (stores.length > 1) for (const s of stores) head.append(el("th", "num", s.type === "hq" ? "Langhaus" : `Lager #${s.id}`));
    head.append(el("th", "num", "Lagerziel"));
    table.append(head);
    const total = w.totalStock();
    for (const t of WARE_TYPES) {
      const tr = el("tr");
      const name = el("td", "eco-ware");
      const img = iconImg(wareIcon(t), 22, STOCK_NAMES[t]);
      if (img) name.append(img);
      name.append(STOCK_NAMES[t]);
      tr.append(name, el("td", "num", String(total[t])));
      if (stores.length > 1) for (const s of stores) tr.append(el("td", "num", String(s.stock[t])));
      const reached = !w.isWanted(t);
      tr.append(el("td", `num ${reached ? "eco-reached" : ""}`, `${stockTarget(t)}${reached ? " ✓" : ""}`));
      table.append(tr);
    }
    sec.append(table, el("p", "eco-hint", "✓ = Lagerziel erreicht: Erzeuger pausieren, solange kein Betrieb die Ware braucht."));
    return sec;
  }

  /** Liste mit ▲ ▼ zum Umsortieren. */
  private orderList<T extends string>(items: T[], label: (t: T) => string, onChange: (next: T[]) => void): HTMLElement {
    const ol = el("ol", "eco-order");
    items.forEach((item, i) => {
      const li = el("li");
      li.append(el("span", "eco-item", label(item)));
      const up = el("button", "", "▲");
      up.disabled = i === 0;
      up.title = "nach oben";
      up.addEventListener("click", () => onChange(move(items, i, -1)));
      const down = el("button", "", "▼");
      down.disabled = i === items.length - 1;
      down.title = "nach unten";
      down.addEventListener("click", () => onChange(move(items, i, 1)));
      li.append(up, down);
      ol.append(li);
    });
    return ol;
  }

  private transportSection(): HTMLElement {
    const w = this.getWorld();
    const sec = el("section");
    sec.append(
      el("h3", "", "Transport-Reihenfolge"),
      el("p", "eco-hint", "Träger nehmen Waren weiter oben zuerst mit. Waren für Betriebe gehen immer vor Waren fürs Lager."),
      this.orderList(w.transportOrder, (t) => STOCK_NAMES[t], (next) => {
        w.setTransportOrder(next);
        this.render();
      }),
    );
    const reset = el("button", "eco-reset", "Standard wiederherstellen");
    reset.addEventListener("click", () => {
      w.setTransportOrder([...MATERIAL_TYPES].sort((a, b) => WARE_PRIORITY[a] - WARE_PRIORITY[b]));
      this.render();
    });
    sec.append(reset);
    return sec;
  }

  private distributionSection(): HTMLElement {
    const w = this.getWorld();
    const sec = el("section");
    sec.append(
      el("h3", "", "Verteilung knapper Waren"),
      el("p", "eco-hint", "Ist zu wenig da, wird der Betrieb weiter oben zuerst beliefert. Baustellen haben immer Vorrang."),
    );
    for (const ware of Object.keys(DEFAULT_DISTRIBUTION) as WareType[]) {
      const order = w.distribution[ware] ?? DEFAULT_DISTRIBUTION[ware]!;
      sec.append(
        el("h4", "", STOCK_NAMES[ware]),
        this.orderList(order, (b) => BUILDINGS[b].name, (next) => {
          w.distribution[ware] = next;
          this.render();
        }),
      );
    }
    const reset = el("button", "eco-reset", "Standard wiederherstellen");
    reset.addEventListener("click", () => {
      w.distribution = structuredClone(DEFAULT_DISTRIBUTION);
      this.render();
    });
    sec.append(reset);
    return sec;
  }
}
