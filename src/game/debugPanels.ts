import type { Point } from "../core/iso";
import { MapObject } from "../core/types";
import { BUILDINGS, JOB_NAMES, OUTDOOR_OUTPUT, STOCK_NAMES, WARE_TYPES, type Job, type StockType, type WareType } from "../core/world/defs";
import type { Building, Flag, Segment, World } from "../core/world/World";
import type { PanelAction } from "../ui/Hud";

/**
 * Inhalte des Debug-Bereichs im Infofeld: interne Zustände und Debug-Befehle.
 * `act` führt eine Änderung aus und aktualisiert danach das Infofeld.
 */
export interface DebugSection {
  rows: [string, string][];
  actions: PanelAction[];
}

type Act = (fn: () => unknown) => () => void;

const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function list<T extends string>(rec: Partial<Record<T, number>>, names: Record<string, string> = STOCK_NAMES): string {
  const parts = Object.entries(rec)
    .filter(([, n]) => (n as number) > 0)
    .map(([k, n]) => `${n} ${names[k] ?? k}`);
  return parts.length ? parts.join(", ") : "–";
}

function buildingLabel(world: World, id: number | null): string {
  if (id === null) return "kein Ziel";
  const b = world.buildings.get(id);
  return b ? `${BUILDINGS[b.type].name} #${id}` : `#${id} (abgerissen)`;
}

function settlerRow(world: World, label: string, id: number | null): [string, string] {
  const s = id !== null ? world.settlers.get(id) : undefined;
  if (!s) return [label, "–"];
  const target = s.target ? ` → ${s.target.x}/${s.target.y}` : "";
  const timer = s.timer > 0 ? ` · ${sec(s.timer)}` : "";
  const walking = s.path.length ? ` · läuft (${s.path.length} Wegpunkte)` : "";
  const carry = s.carrying ? ` · trägt ${STOCK_NAMES[s.carrying]}` : "";
  return [label, `#${s.id} ${s.state}${timer}${target}${walking}${carry}`];
}

export function buildingDebug(world: World, b: Building, act: Act): DebugSection {
  const def = BUILDINGS[b.type];
  const rows: [string, string][] = [
    ["ID / Typ", `#${b.id} ${b.type}`],
    ["Feld / Flagge", `${b.x}/${b.y} · Flagge #${b.flag}`],
  ];
  const actions: PanelAction[] = [];

  if (world.isWarehouse(b)) {
    rows.push(["Lager", list(b.stock)]);
    if (b.type === "hq") actions.push({ label: "Lager auffüllen (+30 Bretter/Steine, +5 Werkzeug)", onClick: act(() => world.debugFillHQ()) });
    return { rows, actions };
  }

  if (!b.done) {
    const total = Object.values(def.cost).reduce((a, n) => a + (n ?? 0), 0);
    rows.push(["Geliefert", list(b.delivered)]);
    rows.push(["Verbaut", `${b.used} / ${total}${b.buildTimer > 0 ? ` · ${sec(b.buildTimer)}` : ""}`]);
    if (b.leveled) rows.push(["Planieren", b.levelTarget === null ? "nicht nötig" : `fertig (Höhe ${b.levelTarget})`]);
    else {
      const m = world.map;
      const corners = [[b.x, b.y], [b.x + 1, b.y], [b.x + 1, b.y + 1], [b.x, b.y + 1]]
        .map(([x, y]) => `${m.vertexHeight(x, y)}${world.isCornerLocked(b, { x, y }) ? " (fest)" : ""}`)
        .join(" / ");
      rows.push(["Planieren", `Ziel ${b.levelTarget ?? "noch offen"} · Ecken o/r/u/l ${corners}`]);
      rows.push(settlerRow(world, "Planierer", b.leveler));
    }
    rows.push(settlerRow(world, "Bauarbeiter", b.builder));
    rows.push(["Unterwegs hierher", list(world.incomingWares(b))]);
    actions.push({ label: "Sofort fertigbauen", onClick: act(() => world.debugFinish(b)) });
    for (const t of Object.keys(def.cost) as WareType[]) {
      actions.push({ label: `+1 ${STOCK_NAMES[t]}`, onClick: act(() => world.debugAddStock(b, t, 1)) });
    }
    return { rows, actions };
  }

  const out = def.recipe?.out === "tool" ? world.chooseTool(b.owner, b.settings.ignoreStockTarget) : (def.recipe?.out ?? (def.outdoor ? OUTDOOR_OUTPUT[def.outdoor.kind] : null));
  rows.push(settlerRow(world, "Arbeiter", b.worker));
  rows.push(["Lager", list(b.stock)]);
  rows.push(["Ausgabe", b.output.length ? b.output.map((t) => STOCK_NAMES[t]).join(", ") : "–"]);
  rows.push(["Unterwegs hierher", list(world.incomingWares(b))]);
  if (def.recipe) {
    const made = def.recipe.out === "tool" ? "Werkzeug" : STOCK_NAMES[def.recipe.out];
    rows.push(["Rezept", `${list(def.recipe.in)} → ${made} in ${sec(def.recipe.time * b.settings.timeFactor)}`]);
  }
  if (def.recipe?.out === "tool") {
    rows.push(["Stellt her", b.making ? STOCK_NAMES[b.making] : "–"]);
  }
  if (def.mine) {
    rows.push(["Rohstoff im Umkreis", `${world.mineReserve(b)} Einheiten${b.exhausted ? " (erschöpft)" : ""}`]);
  }
  if (def.outdoor) {
    rows.push(["Draußen", `${def.outdoor.kind} · Radius ${world.workRadius(b)} · Arbeit ${sec(def.outdoor.time * b.settings.timeFactor)} · Pause ${sec(def.outdoor.rest * b.settings.timeFactor)}`]);
  }
  if (def.recipe?.out === "tool") rows.push(["Nächstes Werkzeug", out ? STOCK_NAMES[out] : "keins (von jedem genug)"]);
  else if (out) rows.push(["Ware gebraucht", world.isWanted(out) ? "ja" : "nein (Lagerziel erreicht)"]);
  const st = b.settings;
  rows.push([
    "Einstellungen",
    [`Zeit ×${st.timeFactor}`, st.radiusBonus ? `Radius ${st.radiusBonus > 0 ? "+" : ""}${st.radiusBonus}` : "", st.ignoreStockTarget ? "Lagerziel ignoriert" : "", st.stopped ? "angehalten" : ""]
      .filter(Boolean)
      .join(" · "),
  ]);

  const setFactor = (f: number) => act(() => (st.timeFactor = Math.min(8, Math.max(0.125, f))));
  actions.push(
    { label: "Zeit ×½", onClick: setFactor(st.timeFactor / 2), enabled: st.timeFactor > 0.125 },
    { label: "Zeit ×2", onClick: setFactor(st.timeFactor * 2), enabled: st.timeFactor < 8 },
    { label: "Zeit ×1", onClick: setFactor(1), enabled: st.timeFactor !== 1 },
  );
  if (def.outdoor) {
    actions.push(
      { label: "Radius −1", onClick: act(() => st.radiusBonus--), enabled: world.workRadius(b) > 1 },
      { label: "Radius +1", onClick: act(() => st.radiusBonus++), enabled: world.workRadius(b) < 20 },
    );
  }
  if (def.recipe || def.outdoor) {
    actions.push({
      label: st.ignoreStockTarget ? "Lagerziel beachten" : "Lagerziel ignorieren",
      onClick: act(() => (st.ignoreStockTarget = !st.ignoreStockTarget)),
    });
  }
  for (const t of Object.keys(def.inputs) as WareType[]) {
    actions.push({ label: `+2 ${STOCK_NAMES[t]}`, onClick: act(() => world.debugAddStock(b, t, 2)) });
  }
  if (def.eatsFood) {
    rows.push(["Außenposten", `Mahlzeiten ${b.meals ?? 0} · beansprucht Radius ${b.claim ?? 0} · Hunger ${((b.hunger ?? 0) / 1000).toFixed(0)} s`]);
    actions.push({ label: "+2 Brot", onClick: act(() => world.debugAddStock(b, "bread", 2)) });
    actions.push({
      label: "Nahrung wegnehmen",
      onClick: act(() => {
        for (const t of ["fish", "meat", "bread"] as const) b.stock[t] = 0;
      }),
    });
  }
  return { rows, actions };
}

export function flagDebug(world: World, f: Flag): DebugSection {
  const rows: [string, string][] = [
    ["ID / Feld", `#${f.id} · ${f.x}/${f.y}`],
    ["Abschnitte", f.segments.map((s) => `#${s}`).join(", ") || "–"],
    ["Gebäude", f.building !== null ? buildingLabel(world, f.building) : "–"],
  ];
  f.wares.forEach((wid, i) => {
    const w = world.wares.get(wid);
    if (!w) return;
    const via = w.nextSeg !== null ? `über #${w.nextSeg}` : "kein Weg";
    const reserved = w.carrier !== null ? ` · reserviert von #${w.carrier}` : "";
    rows.push([`Ware ${i + 1}`, `${STOCK_NAMES[w.type]} → ${buildingLabel(world, w.dest)} · ${via}${reserved}`]);
  });
  return { rows, actions: [] };
}

export function roadDebug(world: World, seg: Segment): DebugSection {
  const a = world.flags.get(seg.a)!;
  const b = world.flags.get(seg.b)!;
  return {
    rows: [
      ["ID", `#${seg.id}`],
      ["Von / nach", `Flagge #${a.id} (${a.x}/${a.y}) → #${b.id} (${b.x}/${b.y})`],
      ["Felder", String(seg.path.length - 1)],
      settlerRow(world, "Träger", seg.carrier),
      ["Position", (() => {
        const c = seg.carrier !== null ? world.settlers.get(seg.carrier) : undefined;
        return c ? `Feld ${c.segIndex} von ${seg.path.length - 1}` : "–";
      })()],
    ],
    actions: [],
  };
}

export function tileDebug(world: World, t: Point): [string, string][] {
  const rows: [string, string][] = [];
  const obj = world.map.getObject(t.x, t.y);
  const grow = world.growthLeft(t.x, t.y);
  if (grow !== null) rows.push(["Wächst noch", sec(grow)]);
  if (obj === MapObject.Rock) rows.push(["Steine übrig", String(world.stonesLeft(t.x, t.y))]);
  if (world.isReserved(t.x, t.y)) rows.push(["Reserviert", "ein Arbeiter ist unterwegs"]);
  return rows;
}

/** Überblick über die ganze Wirtschaft, wenn nichts ausgewählt ist. */
export function globalDebug(world: World, act: Act): DebugSection {
  const jobs = new Map<Job, number>();
  for (const s of world.settlers.values()) if (s.owner === 0) jobs.set(s.job, (jobs.get(s.job) ?? 0) + 1);
  let atFlags = 0;
  let carried = 0;
  for (const w of world.wares.values()) {
    if (w.owner !== 0) continue;
    if (w.flag !== null) atFlags++;
    else carried++;
  }
  const fullFlags = [...world.flags.values()].filter((f) => f.owner === 0 && f.wares.length >= 8).length;
  const notWanted = WARE_TYPES.filter((t) => !world.isWanted(t)).map((t) => STOCK_NAMES[t]);
  const sites = [...world.buildings.values()].filter((b) => b.owner === 0 && !b.done).length;
  return {
    rows: [
      ["Spielzeit", `${Math.floor(world.time / 60000)} min ${Math.floor((world.time % 60000) / 1000)} s`],
      ["Siedler", [...jobs].map(([j, n]) => `${n} ${JOB_NAMES[j]}`).join(", ") || "–"],
      ["Waren", `${atFlags} an Flaggen, ${carried} getragen`],
      ["Volle Flaggen", String(fullFlags)],
      ["Flaggen / Straßen", `${[...world.flags.values()].filter((f) => f.owner === 0).length} / ${[...world.segments.values()].filter((s) => s.owner === 0).length}`],
      ["Freies Land", `${(world.freeLandShare() * 100).toFixed(1)} %, unverändert seit ${Math.floor(world.stalemateFor / 60000)} min`],
      ["Baustellen", String(sites)],
      ["Lager", String(world.warehouses().length)],
      ["Gebiet", world.players.map((p) => `${p.name} ${(world.landShare(p.id) * 100).toFixed(1)} %`).join(", ")],
      ["Sieger", world.winner === null ? "–" : world.players[world.winner].name],
      ["Lagerziel erreicht", notWanted.join(", ") || "–"],
      ["Hergestellt", list(world.produced as Record<StockType, number>)],
    ],
    actions: [
      { label: "Lager auffüllen", onClick: act(() => world.debugFillHQ()) },
      {
        label: "Alle Baustellen fertig",
        enabled: sites > 0,
        onClick: act(() => {
          for (const b of [...world.buildings.values()]) if (b.owner === 0 && !b.done) world.debugFinish(b);
        }),
      },
      { label: "Alles freie Land nehmen (Sieg testen)", enabled: world.winner === null, onClick: act(() => world.debugClaimAll(0)) },
    ],
  };
}
