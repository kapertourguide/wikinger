/** Wirtschaft: stellt Träger und Arbeiter an und ordnet Waren dem Bedarf zu (alle 0,5 Sekunden). */
import { BALANCE, BUILDINGS, FOOD_TYPES, JOB_TOOLS, stockTarget, WARE_TYPES, type Job, type WareType } from "./defs";
import { type Segment, type Building, type Ware, type Player, center, emptyWares } from "./model";
import { routeWaypoints, segmentWaypoints } from "./routes";
import { checkWinner } from "./territory";
import type { World } from "./World";

/** Verteilt Arbeit: Träger und Arbeiter anstellen, Waren zu Bedarf zuordnen. */
export function economy(world: World): void {
  for (const seg of world.segments.values()) if (seg.carrier === null) spawnCarrier(world, seg);

  for (const b of world.buildings.values()) {
    if (b.type === "hq") continue;
    if (!b.done && !b.leveled && b.leveler === null) spawnWorker(world, b, "leveler");
    // Der Bauarbeiter verlässt das Lager erst, wenn der Planierer fertig ist
    if (!b.done && b.leveled && b.builder === null) spawnWorker(world, b, "builder");
    const job = BUILDINGS[b.type].job;
    if (b.done && job && b.worker === null) spawnWorker(world, b, job);
  }

  // Was ist schon unterwegs?
  const incoming = new Map<number, Record<WareType, number>>();
  for (const w of world.wares.values()) {
    if (w.dest === null) continue;
    const rec = incoming.get(w.dest) ?? emptyWares();
    rec[w.type]++;
    incoming.set(w.dest, rec);
  }
  const distCache = new Map<number, ReadonlyMap<number, number>>();
  const distFrom = (flag: number) => {
    let d = distCache.get(flag);
    if (!d) distCache.set(flag, (d = world.flagDistances(flag)));
    return d;
  };

  // Jedes Reich wirtschaftet für sich (Straßennetze verschiedener Reiche sind nie verbunden)
  for (const player of world.players) economyFor(world, player, incoming, distFrom);

  world.rerouteWares();
  checkWinner(world);
}

function economyFor(
  world: World,
  player: Player,
  incoming: Map<number, Record<WareType, number>>,
  distFrom: (flag: number) => ReadonlyMap<number, number>,
): void {
  const owner = player.id;
  const warehouses = world.warehouses(owner);
  const storeIds = new Set(warehouses.map((w) => w.id));
  const isStore = (id: number | null) => id === null || storeIds.has(id);
  const need = (b: Building, type: WareType): number => {
    const def = BUILDINGS[b.type];
    const inc = incoming.get(b.id)?.[type] ?? 0;
    return b.done ? (def.inputs[type] ?? 0) - b.stock[type] - inc : (def.cost[type] ?? 0) - b.delivered[type] - inc;
  };
  const consumers = [...world.buildings.values()].filter((b) => b.owner === owner && !world.isWarehouse(b) && b.type !== "hq");

  /** Eine Ware dieser Art für b besorgen: erst freie Ware unterwegs, dann nächstes Lager mit Bestand. */
  const supply = (b: Building, types: WareType[], dist: ReadonlyMap<number, number>): WareType | null => {
    let free: Ware | null = null;
    let freeD = Infinity;
    for (const type of types) {
      const w = findFreeWare(world, type, dist, isStore, owner);
      if (w && (dist.get(w.flag!) ?? Infinity) < freeD) {
        free = w;
        freeD = dist.get(w.flag!) ?? Infinity;
      }
    }
    if (free) {
      free.dest = b.id;
      return free.type;
    }
    const store = world.nearestWarehouse(
      owner,
      dist,
      (w) => types.some((t) => w.stock[t] > 0) && world.flags.get(w.flag)!.wares.length < BALANCE.flagCapacity,
    );
    if (!store) return null;
    // Bei mehreren möglichen Waren (Nahrung): die nehmen, von der am meisten da ist
    const type = types.filter((t) => store.stock[t] > 0).sort((a, c) => store.stock[c] - store.stock[a])[0];
    store.stock[type]--;
    world.placeWareAtFlag(world.newWare(type, b.id, owner), store.flag);
    return type;
  };

  // Bedarf decken, je Warenart in Verteilungs-Reihenfolge: Baustellen zuerst, dann nach Rang, dann nach Alter
  const openDemand = emptyWares();
  for (const type of WARE_TYPES) {
    const wanting = consumers
      .filter((b) => need(b, type) > 0)
      .sort((a, b) => Number(a.done) - Number(b.done) || world.distributionRank(a, type) - world.distributionRank(b, type) || a.id - b.id);
    for (const b of wanting) {
      let want = need(b, type);
      const dist = distFrom(b.flag);
      while (want > 0 && supply(b, [type], dist)) want--;
      if (want > 0) openDemand[type] += want;
    }
  }

  // Außenposten und Minen: Nahrung beliebiger Art bis zum Vorrat. Minen zuerst, sonst fehlt am Ende Werkzeug.
  const eaters = consumers.filter((b) => b.done && BUILDINGS[b.type].food).sort((a, c) => (BUILDINGS[a.type].mine ? 0 : 1) - (BUILDINGS[c.type].mine ? 0 : 1));
  for (const b of eaters) {
    const buffer = BUILDINGS[b.type].food;
    if (!b.done || !buffer) continue;
    const inc = incoming.get(b.id);
    let want = buffer - FOOD_TYPES.reduce((n, t) => n + b.stock[t] + (inc?.[t] ?? 0), 0);
    const dist = distFrom(b.flag);
    while (want > 0 && supply(b, FOOD_TYPES, dist)) want--;
    if (want > 0) for (const t of FOOD_TYPES) openDemand[t] += want;
  }

  // Lagerziel über alle Lager: Ware gebraucht, wenn ein Betrieb noch Bedarf hat oder die Lager unter dem Ziel liegen
  const toStore = emptyWares();
  for (const w of world.wares.values()) if (w.owner === owner && isStore(w.dest)) toStore[w.type]++;
  const total = world.totalStock(owner);
  for (const type of WARE_TYPES) {
    player.wanted[type] = openDemand[type] > 0 || total[type] + toStore[type] < stockTarget(type);
  }

  // Was niemand braucht, geht ins nächstgelegene Lager
  const storeDist = warehouses.map((w) => ({ w, d: distFrom(w.flag) }));
  for (const ware of world.wares.values()) {
    if (ware.owner !== owner || ware.dest !== null || ware.flag === null) continue;
    let best: Building | null = null;
    let bestD = Infinity;
    for (const { w, d } of storeDist) {
      const x = d.get(ware.flag);
      if (x !== undefined && x < bestD) {
        bestD = x;
        best = w;
      }
    }
    if (best) ware.dest = best.id;
  }
}

/** Nächstgelegene freie Ware dieser Art (liegt an einer Flagge, will nur ins Lager oder noch nirgends hin). */
function findFreeWare(world: World, type: WareType, dist: ReadonlyMap<number, number>, isStore: (id: number | null) => boolean, owner: number): Ware | null {
  let best: Ware | null = null;
  let bestLen = Infinity;
  for (const w of world.wares.values()) {
    if (w.type !== type || w.flag === null || w.owner !== owner) continue;
    if (!isStore(w.dest)) continue;
    const len = dist.get(w.flag);
    if (len !== undefined && len < bestLen) {
      bestLen = len;
      best = w;
    }
  }
  return best;
}

/** Träger kommen aus dem Lager, das einem Ende des Abschnitts am nächsten liegt. */
function spawnCarrier(world: World, seg: Segment): void {
  const da = world.flagDistances(seg.a);
  const db = world.flagDistances(seg.b);
  const wa = world.nearestWarehouse(seg.owner, da);
  const wb = world.nearestWarehouse(seg.owner, db);
  if (!wa && !wb) return;
  const viaA = !!wa && (!wb || da.get(wa.flag)! <= db.get(wb.flag)!);
  const store = (viaA ? wa : wb)!;
  const route = world.routeFlags(store.flag, viaA ? seg.a : seg.b)!;
  const mid = Math.floor((seg.path.length - 1) / 2);
  const s = world.newSettler("carrier", { x: store.x, y: store.y }, seg.owner);
  s.path = [
    center(world.flags.get(store.flag)!),
    ...routeWaypoints(route),
    ...segmentWaypoints(seg, viaA ? 0 : seg.path.length - 1, mid),
  ];
  s.state = "to-seg";
  s.segment = seg.id;
  s.segIndex = mid;
  seg.carrier = s.id;
}

/** Arbeiter kommen aus dem nächstgelegenen Lager, das das nötige Werkzeug hat. */
function spawnWorker(world: World, b: Building, job: Job): void {
  const tool = JOB_TOOLS[job];
  const store = world.nearestWarehouse(b.owner, world.flagDistances(b.flag), (w) => !tool || w.stock[tool] > 0);
  if (!store) return;
  const route = world.routeFlags(store.flag, b.flag);
  if (!route) return;
  if (tool) store.stock[tool]--;
  const s = world.newSettler(job, { x: store.x, y: store.y }, b.owner);
  s.home = store.id; // Werkzeug geht beim Abriss hierher zurück
  s.path = [center(world.flags.get(store.flag)!), ...routeWaypoints(route), center(b)];
  s.state = job === "builder" ? "to-site" : job === "leveler" ? "to-level" : "to-work";
  s.building = b.id;
  if (job === "builder") b.builder = s.id;
  else if (job === "leveler") b.leveler = s.id;
  else b.worker = s.id;
}
