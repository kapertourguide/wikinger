/** Träger: bringen Waren auf ihrem Straßenabschnitt von Flagge zu Flagge. */
import { BALANCE } from "./defs";
import type { Ware, Settler } from "./model";
import { segmentWaypoints } from "./routes";
import type { World } from "./World";

/** Ein Schritt eines Trägers, der gerade nicht läuft. */
export function updateCarrier(world: World, s: Settler, dt: number): void {
  const seg = s.segment !== null ? world.segments.get(s.segment) : undefined;
  if (!seg) {
    world.removeSettler(s, false);
    return;
  }
  const last = seg.path.length - 1;
  const mid = Math.floor(last / 2);

  switch (s.state) {
    case "to-seg":
    case "to-mid":
      s.segIndex = s.state === "to-mid" ? mid : s.segIndex;
      s.state = "idle";
      s.timer = 0;
      return;

    case "idle": {
      // Ware wählen: zuerst an der Flagge, an der der Träger gerade steht, dann nach Vorrang und Alter
      const atEnd = s.segIndex === 0 ? seg.a : s.segIndex === last ? seg.b : null;
      let pick: Ware | null = null;
      let pickEnd = 0;
      let pickScore = Infinity;
      for (const [fid, endIdx] of [
        [seg.a, 0],
        [seg.b, last],
      ] as const) {
        for (const wid of world.flags.get(fid)!.wares) {
          const w = world.wares.get(wid)!;
          if (w.carrier !== null || w.nextSeg !== seg.id) continue;
          // Reihenfolge: hier liegend vor anderer Seite, für Betriebe vor fürs Lager, dann Vorrang und Alter
          const toStorage = w.dest === null || world.isWarehouse(world.buildings.get(w.dest));
          const score =
            (fid === atEnd ? 0 : 2000) + (toStorage ? 1000 : 0) + world.transportRank(seg.owner, w.type) * 100 + Math.min(99, (w.id % 1e6) / 1e4);
          if (score < pickScore) {
            pick = w;
            pickEnd = endIdx;
            pickScore = score;
          }
        }
      }
      if (pick) {
        pick.carrier = s.id;
        s.ware = pick.id;
        s.targetIndex = pickEnd;
        s.path = segmentWaypoints(seg, s.segIndex, pickEnd);
        s.state = "to-pickup";
        return;
      }
      s.timer += dt;
      if (s.timer > BALANCE.carrierIdleReturn && s.segIndex !== mid) {
        s.path = segmentWaypoints(seg, s.segIndex, mid);
        s.state = "to-mid";
      }
      return;
    }

    case "to-pickup": {
      s.segIndex = s.targetIndex;
      const flagId = s.targetIndex === 0 ? seg.a : seg.b;
      const w = s.ware !== null ? world.wares.get(s.ware) : undefined;
      if (!w || w.flag !== flagId || w.nextSeg !== seg.id || w.carrier !== s.id) {
        if (w && w.carrier === s.id) w.carrier = null;
        s.ware = null;
        s.state = "idle";
        s.timer = 0;
        return;
      }
      const f = world.flags.get(flagId)!;
      f.wares = f.wares.filter((x) => x !== w.id);
      w.flag = null;
      s.carrying = w.type;
      s.targetIndex = s.segIndex === 0 ? last : 0;
      s.path = segmentWaypoints(seg, s.segIndex, s.targetIndex);
      s.state = "carrying";
      return;
    }

    case "carrying": {
      s.segIndex = s.targetIndex;
      const flagId = s.targetIndex === 0 ? seg.a : seg.b;
      const w = s.ware !== null ? world.wares.get(s.ware) : undefined;
      if (w) {
        const f = world.flags.get(flagId)!;
        const dest = w.dest !== null ? world.buildings.get(w.dest) : undefined;
        const intoBuilding = dest !== undefined && dest.flag === flagId;
        if (!intoBuilding && f.wares.length >= BALANCE.flagCapacity) {
          // Flagge voll: gegen eine Ware tauschen, die in die Gegenrichtung will (verhindert Verklemmen)
          let back: Ware | undefined;
          for (const id of f.wares) {
            const x = world.wares.get(id)!;
            if (x.nextSeg === seg.id && x.carrier === null && (!back || world.transportRank(seg.owner, x.type) < world.transportRank(seg.owner, back.type))) back = x;
          }
          if (!back) return; // warten, bis Platz ist
          f.wares = f.wares.filter((id) => id !== back!.id);
          back.flag = null;
          back.carrier = s.id;
          world.placeWareAtFlag(w, flagId);
          s.ware = back.id;
          s.carrying = back.type;
          s.targetIndex = s.segIndex === 0 ? last : 0;
          s.path = segmentWaypoints(seg, s.segIndex, s.targetIndex);
          return;
        }
        world.placeWareAtFlag(w, flagId);
      }
      s.ware = null;
      s.carrying = null;
      s.state = "idle";
      s.timer = 0;
      return;
    }

    default:
      s.state = "idle";
  }
}
