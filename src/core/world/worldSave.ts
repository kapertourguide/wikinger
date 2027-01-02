/** Spielwelt sichern und wiederherstellen, auch aus älteren Spielständen. */
import { base64ToBytes, bytesToBase64 } from "../GameMap";
import { BuildSize, Terrain } from "../types";
import { BUILDINGS, DEFAULT_DISTRIBUTION, START_STOCK, TERRITORY, WARE_TYPES, type BuildingType, type WareType } from "./defs";
import { type Player, type WorldSave, DEFAULT_SETTINGS } from "./model";
import { backTiles } from "./placement";
import { landSum } from "./territory";
import type { World } from "./World";

/** Momentaufnahme der Welt. Danach sofort mit JSON.stringify sichern (enthält Verweise auf lebende Objekte). */
export function saveWorld(world: World): WorldSave {
  return {
    map: world.map.toSave(),
    time: world.time,
    nextId: world.nextId,
    economyTimer: world.economyTimer,
    rng: world.rng.getState(),
    players: world.players,
    territory: bytesToBase64(Uint8Array.from(world.territory, (v) => v + 1)),
    winner: world.winner,
    winReason: world.winReason,
    landChangedAt: world.landChangedAt,
    flags: [...world.flags.values()],
    segments: [...world.segments.values()],
    buildings: [...world.buildings.values()],
    wares: [...world.wares.values()],
    settlers: [...world.settlers.values()],
    growth: [...world.growth],
    rockStones: [...world.rockStones],
    resourceAmount: [...world.resourceAmount],
  };
}

/** Verteilung aus einem Spielstand: Reihenfolge behalten, seither neue Waren und Betriebe hinten anhängen. */
function fillDistribution(saved: Player["distribution"]): Player["distribution"] {
  const out: Player["distribution"] = { ...saved };
  for (const [ware, types] of Object.entries(DEFAULT_DISTRIBUTION) as [WareType, BuildingType[]][]) {
    const order = saved[ware] ?? [];
    out[ware] = [...order, ...types.filter((t) => !order.includes(t))];
  }
  return out;
}

/** Spielstand in eine frisch angelegte Welt mit derselben Karte einlesen. Reihenfolgen bleiben erhalten, damit das Spiel identisch weiterläuft. */
export function restoreWorld(world: World, s: WorldSave): World {
  world.time = s.time;
  world.nextId = s.nextId;
  world.economyTimer = s.economyTimer;
  world.rng.setState(s.rng);
  world.winner = s.winner ?? null;
  world.winReason = s.winReason ?? (world.winner !== null ? "share" : null);
  world.landChangedAt = s.landChangedAt ?? s.time;
  if (s.players) {
    for (const p of s.players) {
      world.players.push({ ...p, distribution: fillDistribution(p.distribution) });
      world.setTransportOrder(p.transportOrder, p.id);
    }
  } else {
    // Spielstand-Version 1: ein Spieler, Einstellungen lagen direkt in der Welt
    const p = world.addPlayer();
    p.hqId = s.hqId ?? -1;
    if (s.produced) Object.assign(p.produced, s.produced);
    if (s.wanted) Object.assign(p.wanted, s.wanted);
    if (s.transportOrder) world.setTransportOrder(s.transportOrder, 0);
    if (s.distribution) p.distribution = fillDistribution(s.distribution);
  }
  const idx = (x: number, y: number) => y * world.map.width + x;

  for (const f of s.flags) {
    world.flags.set(f.id, f);
    world.flagAt[idx(f.x, f.y)] = f.id;
  }
  for (const seg of s.segments) {
    world.segments.set(seg.id, seg);
    for (let i = 1; i < seg.path.length - 1; i++) world.roadAt[idx(seg.path[i].x, seg.path[i].y)] = seg.id;
  }
  for (const b of s.buildings) {
    // Ältere Spielstände ohne neuere Felder bekommen Standardwerte
    b.settings = { ...DEFAULT_SETTINGS, ...b.settings };
    world.buildings.set(b.id, b);
    world.buildingAt[idx(b.x, b.y)] = b.id;
    if (BUILDINGS[b.type].size === BuildSize.Large) {
      for (const t of backTiles(b.x, b.y)) if (world.map.inBounds(t.x, t.y)) world.footprintAt[idx(t.x, t.y)] = b.id;
    }
  }
  for (const w of s.wares) world.wares.set(w.id, w);
  for (const st of s.settlers) {
    world.settlers.set(st.id, st);
    if (st.target) world.reservedTiles.add(idx(st.target.x, st.target.y));
  }
  for (const [i, ms] of s.growth) world.growth.set(i, ms);
  for (const [i, n] of s.rockStones) world.rockStones.set(i, n);
  for (const [i, n] of s.resourceAmount ?? []) world.resourceAmount.set(i, n);
  // Ältere Spielstände kennen neuere Warenarten noch nicht: fehlende Einträge auffüllen
  const fill = (rec: Record<string, number>) => {
    for (const t of WARE_TYPES) rec[t] ??= 0;
  };
  for (const b of s.buildings) {
    // Zangen kamen später dazu: ohne welche ließe sich dort nie wieder eine Schmelze besetzen
    if (b.type === "hq") b.stock.tongs ??= START_STOCK.tongs;
    fill(b.stock);
    fill(b.delivered);
  }
  for (const p of world.players) {
    fill(p.produced);
    for (const t of WARE_TYPES) p.wanted[t] ??= true;
  }
  // Spielstand-Version 1: alles gehört Reich 0
  for (const e of [...s.flags, ...s.segments, ...s.buildings, ...s.wares, ...s.settlers]) e.owner ??= 0;
  if (s.territory) {
    const t = base64ToBytes(s.territory, world.territory.length, "Gebiet");
    for (let i = 0; i < t.length; i++) world.territory[i] = t[i] - 1;
  } else {
    // Version 1 kannte kein Gebiet: Langhaus-Radius und etwas Land um alles Gebaute
    const hq = world.buildings.get(world.players[0].hqId);
    if (hq) world.claim(0, hq.x, hq.y, TERRITORY.hqRadius);
    for (const b of s.buildings) world.claim(0, b.x, b.y, TERRITORY.outpostStartRadius);
    for (const f of s.flags) world.claim(0, f.x, f.y, 2);
  }
  // Landfläche je Reich aus dem Gebiet neu zählen (sicherer als gespeicherte Zahlen)
  for (const p of world.players) p.land = 0;
  for (let i = 0; i < world.territory.length; i++) {
    const o = world.territory[i];
    if (o >= 0 && world.map.terrain[i] !== Terrain.Water) world.players[o].land++;
  }
  // Sonst sähe der erste Vergleich nach dem Laden wie eine Änderung aus, und der Stillstand zählte wieder von vorn
  world.landSignature = landSum(world);
  for (const p of world.players) {
    if (!world.buildings.has(p.hqId)) throw new Error(`Spielstand beschädigt: Langhaus von ${p.name} fehlt`);
  }
  world.staticDirty = true;
  return world;
}
