/** Bauarbeiter und Arbeiter in Betrieben, Minen und Außenposten. */
import { BALANCE, BUILDINGS, FOOD_TYPES, OUTDOOR_OUTPUT, WARE_TYPES, type WareType } from "./defs";
import { type Settler, center } from "./model";
import { findOutdoorTarget, approachPoint, finishOutdoor } from "./outdoor";
import { chooseTool, findMineTile, mineOne } from "./production";
import { routeWaypoints } from "./routes";
import { outpostMeal } from "./territory";
import { walkPath } from "./walking";
import type { World } from "./World";

/** Zurück ins nächstgelegene Lager (dort wird das Werkzeug wieder eingelagert). */
export function sendHome(world: World, s: Settler): void {
  const b = s.building !== null ? world.buildings.get(s.building) : undefined;
  const store = b ? world.nearestWarehouse(b.owner, world.flagDistances(b.flag)) : null;
  const route = b && store ? world.routeFlags(b.flag, store.flag) : null;
  if (b && store && route) {
    s.path = [center(world.flags.get(b.flag)!), ...routeWaypoints(route), center(store)];
    s.state = "returning";
    s.building = null;
    s.home = store.id;
  } else {
    world.removeSettler(s, true);
  }
}

export function updateBuilder(world: World, s: Settler, dt: number): void {
  if (s.state === "returning") {
    world.removeSettler(s, true);
    return;
  }
  const b = s.building !== null ? world.buildings.get(s.building) : undefined;
  if (!b) {
    world.removeSettler(s, true);
    return;
  }
  if (s.state === "to-site") {
    s.state = "building";
    return;
  }
  // Erst bauen, wenn der Planierer fertig ist
  if (!b.leveled) return;
  // Bauen: jedes angelieferte Material wird in BALANCE.buildTimePerMaterial verbaut
  const total = world.totalCost(b.type);
  if (b.buildTimer > 0) {
    b.buildTimer -= dt;
    if (b.buildTimer <= 0) {
      b.buildTimer = 0;
      b.used++;
    }
  } else {
    const delivered = WARE_TYPES.reduce((sum, t) => sum + b.delivered[t], 0);
    if (delivered > b.used) b.buildTimer = BALANCE.buildTimePerMaterial;
  }
  if (b.used >= total && b.buildTimer === 0) {
    b.done = true;
    b.builder = null;
    world.staticDirty = true;
    sendHome(world, s);
  }
}

export function updateWorker(world: World, s: Settler, dt: number): void {
  if (s.state === "returning") {
    world.removeSettler(s, true);
    return;
  }
  const b = s.building !== null ? world.buildings.get(s.building) : undefined;
  if (!b) {
    world.removeSettler(s, true);
    return;
  }
  const def = BUILDINGS[b.type];
  const home = center(b);

  switch (s.state) {
    case "to-work":
      s.state = "home";
      s.timer = 1000;
      return;

    case "home": {
      // Erst Fertiges zur Flagge bringen
      if (b.output.length) {
        const f = world.flags.get(b.flag)!;
        if (f.wares.length < BALANCE.flagCapacity) {
          s.carrying = b.output[0];
          s.path = [center(f)];
          s.state = "to-flag";
        }
        return;
      }
      s.timer -= dt;
      if (s.timer > 0) return;

      // Außenposten: der Wächter isst regelmäßig, und mit jeder Mahlzeit wächst das Gebiet
      if (def.eatsFood) {
        outpostMeal(world, b, s);
        return;
      }

      // Vom Spieler angehalten
      if (b.settings.stopped) {
        b.paused = false;
        s.timer = 1000;
        return;
      }
      // Lager voll und niemand braucht die Ware: Pause (der Werkzeugmacher wählt selbst, was gebraucht wird)
      const ignore = b.settings.ignoreStockTarget;
      let out: WareType | null;
      if (def.recipe?.out === "tool") {
        out = chooseTool(world, b.owner, ignore);
        b.paused = out === null;
      } else {
        out = def.recipe ? def.recipe.out : OUTDOOR_OUTPUT[def.outdoor?.kind ?? "forester"];
        b.paused = out !== null && !world.players[b.owner].wanted[out] && !ignore;
      }
      if (b.paused) {
        s.timer = 2000;
        return;
      }

      if (def.recipe) {
        // Werkstatt (und Mine): arbeiten, sobald alle Zutaten, Nahrung und Rohstoff da sind
        const needs = Object.entries(def.recipe.in) as [WareType, number][];
        const food = def.mine ? FOOD_TYPES.filter((t) => b.stock[t] > 0).sort((a, c) => b.stock[c] - b.stock[a])[0] : undefined;
        const vein = def.mine ? findMineTile(world, b) : null;
        b.exhausted = !!def.mine && vein === null;
        if (needs.every(([t, n]) => b.stock[t] >= n) && (!def.mine || (food && vein !== null))) {
          for (const [t, n] of needs) b.stock[t] -= n;
          if (food) b.stock[food]--;
          if (vein !== null) mineOne(world, vein);
          b.making = out ?? undefined;
          s.state = "working";
          s.timer = def.recipe.time * b.settings.timeFactor;
        } else s.timer = b.exhausted ? 5000 : 500;
      } else if (def.outdoor) {
        // Draußen: Ziel suchen, reservieren, hingehen
        const target = findOutdoorTarget(world, b, def.outdoor.kind, world.workRadius(b));
        if (!target) {
          s.timer = 4000;
          return;
        }
        world.reservedTiles.add(world.idx(target.x, target.y));
        s.target = target;
        // Erst aus der Tür zur Flagge, dann zu Fuß um Gebäude, Bäume, Felsen und Wasser herum zum Ziel
        const flag = world.flags.get(b.flag)!;
        const out = center(flag);
        s.path = [out, ...walkPath(world, out, approachPoint(def.outdoor.kind, target))];
        s.state = "to-target";
      }
      return;
    }

    case "to-target":
      s.state = "gathering";
      s.timer = (def.outdoor?.time ?? 1000) * b.settings.timeFactor;
      return;

    case "gathering": {
      s.timer -= dt;
      if (s.timer > 0) return;
      const t = s.target!;
      const ware = finishOutdoor(world, b, def.outdoor!.kind, t);
      world.reservedTiles.delete(world.idx(t.x, t.y));
      s.target = null;
      if (ware) {
        s.carrying = ware;
        world.players[b.owner].produced[ware]++;
      }
      // Zurück über die Flagge ins Haus
      const back = center(world.flags.get(b.flag)!);
      s.path = [...walkPath(world, { x: s.x, y: s.y }, back), home];
      s.state = "to-home";
      return;
    }

    case "to-home":
      if (s.carrying) b.output.push(s.carrying);
      s.carrying = null;
      s.state = "home";
      s.timer = (def.outdoor?.rest ?? 300) * b.settings.timeFactor;
      return;

    case "working": {
      s.timer -= dt;
      if (s.timer > 0) return;
      const out = def.recipe!.out === "tool" ? b.making! : def.recipe!.out;
      b.making = undefined;
      const count = def.recipe!.count ?? 1;
      for (let i = 0; i < count; i++) b.output.push(out);
      world.players[b.owner].produced[out] += count;
      s.state = "home";
      s.timer = 300;
      return;
    }

    case "to-flag": {
      const f = world.flags.get(b.flag)!;
      if (f.wares.length >= BALANCE.flagCapacity) return; // warten, bis Platz ist
      const type = b.output.shift();
      if (type) world.placeWareAtFlag(world.newWare(type, null, b.owner), f.id);
      s.carrying = null;
      s.path = [home];
      s.state = "from-flag";
      return;
    }

    case "from-flag":
      s.state = "home";
      s.timer = 300;
      return;

    default:
      s.state = "home";
  }
}
