import { FOOD_TYPES, MATERIAL_TYPES } from "../core/world/defs";
import type { World } from "../core/world/World";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Siegbildschirm: wer gewonnen hat und warum, dazu eine Übersicht aller Reiche. */
export class VictoryDialog {
  private readonly root = $<HTMLDivElement>("victory");

  constructor(
    private readonly cb: { newGame: () => void; setPaused: (p: boolean) => void },
  ) {
    $<HTMLButtonElement>("vic-continue").addEventListener("click", () => this.close());
    $<HTMLButtonElement>("vic-new").addEventListener("click", () => {
      this.close();
      this.cb.newGame();
    });
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  open(world: World): void {
    const winner = world.winner === null ? null : world.players[world.winner];
    const minutes = Math.floor(world.time / 60_000);
    $<HTMLDivElement>("vic-title").textContent = !winner ? "Spielende" : winner.id === 0 ? "Sieg!" : `${winner.name} hat gewonnen`;
    $<HTMLDivElement>("vic-sub").textContent =
      (world.winReason === "stalemate"
        ? "Kaum noch freies Land, und zehn Minuten lang hat sich an keinem Gebiet etwas geändert: Das größte Reich gewinnt."
        : winner
          ? `${winner.id === 0 ? "Dir gehört" : `${winner.name} gehört`} die Hälfte des Landes.`
          : "") + ` Spielzeit: ${Math.floor(minutes / 60)} h ${minutes % 60} min.`;

    const table = $<HTMLTableElement>("vic-table");
    const head = document.createElement("tr");
    for (const h of ["Reich", "Gebiet", "Gebäude", "Außenposten", "Waren", "Nahrung"]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    const rows = [...world.players]
      .sort((a, b) => b.land - a.land)
      .map((p) => {
        const bs = [...world.buildings.values()].filter((b) => b.owner === p.id && b.done);
        const tr = document.createElement("tr");
        const name = document.createElement("td");
        const dot = document.createElement("span");
        dot.className = "realm-dot";
        dot.style.background = `#${p.color.toString(16).padStart(6, "0")}`;
        name.append(dot, document.createTextNode(p.name));
        const cells = [
          `${(world.landShare(p.id) * 100).toFixed(1)} %`,
          String(bs.length),
          String(bs.filter((b) => b.type === "outpost").length),
          String(MATERIAL_TYPES.reduce((n, t) => n + p.produced[t], 0)),
          String(FOOD_TYPES.reduce((n, t) => n + p.produced[t], 0)),
        ].map((t) => {
          const td = document.createElement("td");
          td.textContent = t;
          return td;
        });
        tr.append(name, ...cells);
        return tr;
      });
    table.replaceChildren(head, ...rows);
    this.root.classList.remove("hidden");
    this.cb.setPaused(true);
  }

  close(): void {
    this.root.classList.add("hidden");
    this.cb.setPaused(false);
  }
}
