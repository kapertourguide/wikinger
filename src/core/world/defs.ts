import { BuildSize, Resource } from "../types";

/** Rohstoffe und Erzeugnisse. */
export type MaterialType =
  | "log"
  | "board"
  | "stone"
  | "fish"
  | "meat"
  | "grain"
  | "flour"
  | "water"
  | "bread"
  | "pig"
  | "coal"
  | "ironore"
  | "iron"
  | "goldore"
  | "goldbar"
  | "coin"
  | "jewelry"
  | "honey"
  | "mead";
/** Werkzeuge: vom Werkzeugmacher hergestellt, ins Lager getragen und beim Anstellen eines Arbeiters verbraucht. */
export type ToolType =
  | "axe"
  | "saw"
  | "hammer"
  | "pickaxe"
  | "shovel"
  | "rod"
  | "bow"
  | "scythe"
  | "cleaver"
  | "rollingpin"
  | "tongs";
/** Alles, was über Straßen getragen wird und im Lager liegt. */
export type WareType = MaterialType | ToolType;
export type StockType = WareType;

export const MATERIAL_TYPES: MaterialType[] = [
  "log",
  "board",
  "stone",
  "fish",
  "meat",
  "grain",
  "flour",
  "water",
  "bread",
  "pig",
  "coal",
  "ironore",
  "iron",
  "goldore",
  "goldbar",
  "coin",
  "jewelry",
  "honey",
  "mead",
];
export const TOOL_TYPES: ToolType[] = ["axe", "saw", "hammer", "pickaxe", "shovel", "rod", "bow", "scythe", "cleaver", "rollingpin", "tongs"];
export const WARE_TYPES: WareType[] = [...MATERIAL_TYPES, ...TOOL_TYPES];

export const isTool = (t: WareType): t is ToolType => (TOOL_TYPES as string[]).includes(t);

/**
 * Transport-Vorrang der Materialien: kleinere Zahl wird zuerst getragen. Baustoffe zuerst, damit Baustellen nicht warten.
 * Werkzeuge sind selten und werden immer vor allem anderen getragen.
 */
export const WARE_PRIORITY: Record<MaterialType, number> = {
  board: 0,
  stone: 1,
  iron: 2,
  log: 3,
  grain: 4,
  flour: 5,
  water: 6,
  pig: 7,
  fish: 8,
  meat: 9,
  bread: 10,
  coal: 11,
  ironore: 12,
  goldore: 13,
  honey: 14,
  goldbar: 15,
  mead: 16,
  coin: 17,
  jewelry: 18,
};

/** Nahrung für Außenposten, in dieser Reihenfolge bevorzugt, wenn gleich viel da ist. */
export const FOOD_TYPES: MaterialType[] = ["bread", "meat", "fish"];

/** Gebiet und Sieg (Version 1 ohne Militär). */
export const TERRITORY = {
  /** Stillstand: Ändert sich so lange an keinem Gebiet etwas, gewinnt das größte Reich … */
  stalemateTime: 10 * 60_000,
  /** … aber frühestens nach dieser Spielzeit. */
  stalemateMinTime: 30 * 60_000,
  /** … und nur, wenn höchstens so viel Land noch frei ist (sonst kann noch jemand wachsen). */
  stalemateFreeShare: 0.3,
  /** Radius des Langhauses. */
  hqRadius: 9,
  /** Radius eines Außenpostens nach der ersten Mahlzeit. */
  outpostStartRadius: 5,
  /** Alle so viele Mahlzeiten wächst der Radius um 1. */
  mealsPerRadius: 2,
  outpostMaxRadius: 9,
  /** Nahrungsvorrat eines Außenpostens. */
  foodCapacity: 4,
  /** Ein Außenposten isst alle so viele ms eine Nahrung. */
  mealInterval: 120_000,
  /** So lange ohne Nahrung, bis der Radius um 1 schrumpft (danach jeweils wieder so lange). */
  shrinkInterval: 90_000,
  /** Anteil des Landes (alle Felder außer Wasser), mit dem ein Reich gewinnt. */
  winShare: 0.5,
};

/** Schwierigkeit der KI-Gegner. */
export type AiLevel = "easy" | "normal" | "hard";
export const AI_LEVEL_NAMES: Record<AiLevel, string> = { easy: "leicht", normal: "mittel", hard: "schwer" };

export const PLAYER_COLORS = [0x2f6fd6, 0xd04a3a, 0xe0b030, 0x8a4ac8];
export const PLAYER_NAMES = ["Du", "Ragnar", "Freydis", "Bjorn"];

/** Lager: Langhaus und Lagerhäuser. */
export const WAREHOUSE_TYPES: BuildingType[] = ["hq", "storehouse"];

/**
 * Verteilung knapper Waren: Welche Betriebe zuerst beliefert werden (Standard-Reihenfolge).
 * Nur Waren mit mehreren Verbrauchern; Baustellen werden immer vor Betrieben beliefert.
 */
export const DEFAULT_DISTRIBUTION: Partial<Record<WareType, BuildingType[]>> = {
  grain: ["mill", "pigfarm", "brewery"],
  water: ["bakery", "pigfarm", "brewery"],
  coal: ["smelter", "goldsmelter", "mint", "goldsmith"],
  goldbar: ["mint", "goldsmith"],
};

/**
 * Lagerziel: Betriebe pausieren, wenn niemand ihre Ware braucht und im Lager (plus unterwegs dorthin)
 * schon so viel davon liegt. Verhindert, dass Straßen mit Waren verstopfen, die keiner will.
 */
export const STOCK_TARGET: Record<MaterialType, number> = {
  log: 20,
  board: 40,
  stone: 40,
  grain: 12,
  flour: 10,
  water: 10,
  pig: 6,
  fish: 30,
  meat: 30,
  bread: 30,
  coal: 10,
  ironore: 10,
  iron: 8,
  goldore: 10,
  goldbar: 6,
  coin: 20,
  jewelry: 10,
  honey: 10,
  mead: 20,
};

/** Lagerziel je Werkzeug: Der Werkzeugmacher pausiert, wenn von jedem Werkzeug so viele da sind und keiner wartet. */
export const TOOL_TARGET = 3;

/** Lagerziel einer Ware (Werkzeuge: TOOL_TARGET). */
export function stockTarget(t: WareType): number {
  return isTool(t) ? TOOL_TARGET : STOCK_TARGET[t];
}

export const STOCK_NAMES: Record<StockType, string> = {
  log: "Baumstämme",
  board: "Bretter",
  stone: "Steine",
  fish: "Fisch",
  meat: "Fleisch",
  grain: "Getreide",
  flour: "Mehl",
  water: "Wasser",
  bread: "Brot",
  pig: "Schweine",
  coal: "Kohle",
  ironore: "Eisenerz",
  iron: "Eisen",
  goldore: "Golderz",
  goldbar: "Goldbarren",
  coin: "Münzen",
  jewelry: "Schmuck",
  honey: "Honig",
  mead: "Met",
  axe: "Äxte",
  saw: "Sägen",
  hammer: "Hämmer",
  pickaxe: "Spitzhacken",
  shovel: "Schaufeln",
  rod: "Angeln",
  bow: "Bögen",
  scythe: "Sensen",
  cleaver: "Beile",
  rollingpin: "Nudelhölzer",
  tongs: "Zangen",
};

export type Job =
  | "carrier"
  | "guard"
  | "builder"
  | "leveler"
  | "woodcutter"
  | "forester"
  | "stonemason"
  | "sawyer"
  | "fisher"
  | "hunter"
  | "farmer"
  | "wellkeeper"
  | "miller"
  | "baker"
  | "pigbreeder"
  | "butcher"
  | "miner"
  | "smelter"
  | "toolsmith"
  | "beekeeper"
  | "brewer"
  | "minter"
  | "goldsmith";

export const JOB_NAMES: Record<Job, string> = {
  carrier: "Träger",
  guard: "Wächter",
  builder: "Bauarbeiter",
  leveler: "Planierer",
  woodcutter: "Holzfäller",
  forester: "Förster",
  stonemason: "Steinmetz",
  sawyer: "Schreiner",
  fisher: "Fischer",
  hunter: "Jäger",
  farmer: "Bauer",
  wellkeeper: "Brunnenbauer",
  miller: "Müller",
  baker: "Bäcker",
  pigbreeder: "Schweinezüchter",
  butcher: "Metzger",
  miner: "Bergmann",
  smelter: "Schmelzer",
  toolsmith: "Werkzeugmacher",
  beekeeper: "Imker",
  brewer: "Brauer",
  minter: "Münzer",
  goldsmith: "Goldschmied",
};

export const JOB_TOOLS: Partial<Record<Job, ToolType>> = {
  builder: "hammer",
  leveler: "shovel",
  woodcutter: "axe",
  forester: "shovel",
  stonemason: "pickaxe",
  sawyer: "saw",
  fisher: "rod",
  hunter: "bow",
  farmer: "scythe",
  baker: "rollingpin",
  butcher: "cleaver",
  miner: "pickaxe",
  smelter: "tongs",
  toolsmith: "hammer",
  minter: "hammer",
  goldsmith: "hammer",
};

/** Arbeit draußen in der Umgebung des Gebäudes. */
export type OutdoorKind = "woodcutter" | "forester" | "quarry" | "fisher" | "hunter" | "farmer" | "beekeeper";

/** Was die Arbeit draußen einbringt (der Förster pflanzt nur, Bauern säen auch ohne Bedarf). */
export const OUTDOOR_OUTPUT: Record<OutdoorKind, WareType | null> = {
  woodcutter: "log",
  forester: null,
  quarry: "stone",
  fisher: "fish",
  hunter: "meat",
  farmer: null,
  beekeeper: "honey",
};

export interface Recipe {
  in: Partial<Record<WareType, number>>;
  /** "tool" = der Werkzeugmacher wählt selbst, welches Werkzeug gebraucht wird. */
  out: MaterialType | "tool";
  /** Stück je Arbeitsgang (Standard: 1). */
  count?: number;
  time: number;
}

/** Mine: baut einen Rohstoff aus dem Berg im Umkreis ab. */
export interface MineWork {
  resource: Resource;
  radius: number;
}

export interface OutdoorWork {
  kind: OutdoorKind;
  /** Suchradius in Feldern. */
  radius: number;
  /** Dauer der Arbeit am Ziel in ms. */
  time: number;
  /** Pause im Gebäude nach jedem Gang in ms. */
  rest: number;
}

export type BuildingType =
  | "hq"
  | "storehouse"
  | "outpost"
  | "woodcutter"
  | "forester"
  | "quarry"
  | "sawmill"
  | "fisher"
  | "hunter"
  | "farm"
  | "well"
  | "mill"
  | "bakery"
  | "pigfarm"
  | "slaughterhouse"
  | "coalmine"
  | "ironmine"
  | "granitemine"
  | "goldmine"
  | "smelter"
  | "toolsmith"
  | "beekeeper"
  | "brewery"
  | "goldsmelter"
  | "mint"
  | "goldsmith";

export interface BuildingDef {
  name: string;
  size: BuildSize.Small | BuildSize.Medium | BuildSize.Large | BuildSize.Mine;
  cost: Partial<Record<WareType, number>>;
  job: Job | null;
  /** Werkstatt: verarbeitet Waren. */
  recipe?: Recipe;
  /** Arbeit draußen: fällen, pflanzen, abbauen, fischen, jagen, säen und ernten. */
  outdoor?: OutdoorWork;
  /** Eingangslager, das das Gebäude vorrätig halten will. */
  inputs: Partial<Record<WareType, number>>;
  /** Kurze Beschreibung fürs Baumenü. */
  info: string;
  /** Außenposten: der Wächter isst und beansprucht damit Land. */
  eatsFood?: boolean;
  /** Vorrat an Nahrung beliebiger Art (Fisch, Fleisch oder Brot), den das Gebäude halten will. */
  food?: number;
  /** Mine: verbraucht pro Arbeitsgang 1 Nahrung und 1 Einheit Rohstoff aus dem Berg. */
  mine?: MineWork;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  hq: { name: "Langhaus", size: BuildSize.Large, cost: {}, job: null, inputs: {}, info: "Hauptquartier und Lager" },
  outpost: {
    name: "Außenposten",
    size: BuildSize.Small,
    cost: { board: 2, stone: 1 },
    job: "guard",
    inputs: {},
    eatsFood: true,
    food: 4,
    info: "Beansprucht Land, wenn er mit Nahrung versorgt wird",
  },
  storehouse: {
    name: "Lagerhaus",
    size: BuildSize.Medium,
    cost: { board: 4, stone: 3 },
    job: null,
    inputs: {},
    info: "Zusätzliches Lager: kürzere Wege für Waren, Siedler und Werkzeug",
  },

  // Bau-Kette
  woodcutter: {
    name: "Holzfäller",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "woodcutter",
    outdoor: { kind: "woodcutter", radius: 6, time: 4000, rest: 2500 },
    inputs: {},
    info: "Fällt Bäume → Baumstämme",
  },
  forester: {
    name: "Förster",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "forester",
    outdoor: { kind: "forester", radius: 5, time: 3000, rest: 5000 },
    inputs: {},
    info: "Pflanzt neue Bäume",
  },
  quarry: {
    name: "Steinbruch",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "stonemason",
    outdoor: { kind: "quarry", radius: 6, time: 5000, rest: 2500 },
    inputs: {},
    info: "Haut Steine aus Felsen",
  },
  sawmill: {
    name: "Sägewerk",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "sawyer",
    recipe: { in: { log: 1 }, out: "board", time: 5000 },
    inputs: { log: 2 },
    info: "Baumstamm → Brett",
  },

  // Nahrungs-Kette
  fisher: {
    name: "Fischer",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "fisher",
    outdoor: { kind: "fisher", radius: 7, time: 6000, rest: 3000 },
    inputs: {},
    info: "Angelt am Ufer → Fisch",
  },
  hunter: {
    name: "Jäger",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "hunter",
    outdoor: { kind: "hunter", radius: 8, time: 5000, rest: 4000 },
    inputs: {},
    info: "Jagt Wild → Fleisch",
  },
  farm: {
    name: "Bauernhof",
    size: BuildSize.Large,
    cost: { board: 3, stone: 3 },
    job: "farmer",
    outdoor: { kind: "farmer", radius: 3, time: 3000, rest: 2000 },
    inputs: {},
    info: "Sät und erntet → Getreide",
  },
  well: {
    name: "Brunnen",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "wellkeeper",
    recipe: { in: {}, out: "water", time: 6000 },
    inputs: {},
    info: "Schöpft Wasser",
  },
  mill: {
    name: "Mühle",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "miller",
    recipe: { in: { grain: 1 }, out: "flour", time: 5000 },
    inputs: { grain: 2 },
    info: "Getreide → Mehl",
  },
  bakery: {
    name: "Bäckerei",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "baker",
    recipe: { in: { flour: 1, water: 1 }, out: "bread", time: 5000 },
    inputs: { flour: 2, water: 2 },
    info: "Mehl + Wasser → Brot",
  },
  pigfarm: {
    name: "Schweinezucht",
    size: BuildSize.Large,
    cost: { board: 3, stone: 3 },
    job: "pigbreeder",
    recipe: { in: { grain: 1, water: 1 }, out: "pig", time: 8000 },
    inputs: { grain: 2, water: 2 },
    info: "Getreide + Wasser → Schwein",
  },
  slaughterhouse: {
    name: "Schlachter",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "butcher",
    recipe: { in: { pig: 1 }, out: "meat", time: 4000 },
    inputs: { pig: 2 },
    info: "Schwein → Fleisch",
  },

  // Metall-Kette
  coalmine: {
    name: "Kohlemine",
    size: BuildSize.Mine,
    cost: { board: 4 },
    job: "miner",
    recipe: { in: {}, out: "coal", time: 6000 },
    food: 2,
    mine: { resource: Resource.Coal, radius: 2 },
    inputs: {},
    info: "Nahrung → Kohle (nur am Berg mit Kohle)",
  },
  ironmine: {
    name: "Eisenmine",
    size: BuildSize.Mine,
    cost: { board: 4 },
    job: "miner",
    recipe: { in: {}, out: "ironore", time: 6000 },
    food: 2,
    mine: { resource: Resource.Iron, radius: 2 },
    inputs: {},
    info: "Nahrung → Eisenerz (nur am Berg mit Eisen)",
  },
  granitemine: {
    name: "Granitmine",
    size: BuildSize.Mine,
    cost: { board: 4 },
    job: "miner",
    recipe: { in: {}, out: "stone", count: 2, time: 9000 },
    food: 2,
    mine: { resource: Resource.Granite, radius: 2 },
    inputs: {},
    info: "Nahrung → 2 Steine (nur am Berg mit Granit)",
  },
  goldmine: {
    name: "Goldmine",
    size: BuildSize.Mine,
    cost: { board: 4, stone: 2 },
    job: "miner",
    recipe: { in: {}, out: "goldore", time: 9000 },
    food: 2,
    mine: { resource: Resource.Gold, radius: 2 },
    inputs: {},
    info: "Nahrung → Golderz (nur am Berg mit Gold)",
  },
  smelter: {
    name: "Eisenschmelze",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "smelter",
    recipe: { in: { ironore: 1, coal: 1 }, out: "iron", time: 7000 },
    inputs: { ironore: 2, coal: 2 },
    info: "Eisenerz + Kohle → Eisen",
  },
  toolsmith: {
    name: "Werkzeugmacher",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 2 },
    job: "toolsmith",
    recipe: { in: { iron: 1, board: 1 }, out: "tool", time: 8000 },
    inputs: { iron: 2, board: 2 },
    info: "Eisen + Brett → Werkzeug (das am dringendsten gebraucht wird)",
  },

  // Met-Kette
  beekeeper: {
    name: "Imker",
    size: BuildSize.Small,
    cost: { board: 2 },
    job: "beekeeper",
    outdoor: { kind: "beekeeper", radius: 6, time: 5000, rest: 4000 },
    inputs: {},
    info: "Sammelt Honig, am meisten bei Wiesen, Bäumen und Getreidefeldern",
  },
  brewery: {
    name: "Met-Brauerei",
    size: BuildSize.Medium,
    cost: { board: 3, stone: 2 },
    job: "brewer",
    recipe: { in: { honey: 1, water: 1, grain: 1 }, out: "mead", time: 8000 },
    inputs: { honey: 2, water: 2, grain: 2 },
    info: "Honig + Wasser + Getreide → Met",
  },

  // Gold-Kette
  goldsmelter: {
    name: "Goldschmelze",
    size: BuildSize.Medium,
    cost: { board: 2, stone: 3 },
    job: "smelter",
    recipe: { in: { goldore: 1, coal: 1 }, out: "goldbar", time: 8000 },
    inputs: { goldore: 2, coal: 2 },
    info: "Golderz + Kohle → Goldbarren",
  },
  mint: {
    name: "Münzprägerei",
    size: BuildSize.Medium,
    cost: { board: 3, stone: 3 },
    job: "minter",
    recipe: { in: { goldbar: 1, coal: 1 }, out: "coin", count: 2, time: 7000 },
    inputs: { goldbar: 2, coal: 2 },
    info: "Goldbarren + Kohle → 2 Münzen",
  },
  goldsmith: {
    name: "Goldschmied",
    size: BuildSize.Medium,
    cost: { board: 3, stone: 2 },
    job: "goldsmith",
    recipe: { in: { goldbar: 1, coal: 1 }, out: "jewelry", time: 10000 },
    inputs: { goldbar: 2, coal: 2 },
    info: "Goldbarren + Kohle → Schmuck",
  },
};

/** Was der Spieler über das Baumenü setzen darf, in Menü-Reihenfolge (das Langhaus steht von Anfang an). */
export const PLAYER_BUILDINGS: BuildingType[] = [
  "outpost",
  "storehouse",
  "woodcutter",
  "forester",
  "quarry",
  "sawmill",
  "fisher",
  "hunter",
  "well",
  "farm",
  "mill",
  "bakery",
  "pigfarm",
  "slaughterhouse",
  "coalmine",
  "ironmine",
  "granitemine",
  "goldmine",
  "smelter",
  "toolsmith",
  "beekeeper",
  "brewery",
  "goldsmelter",
  "mint",
  "goldsmith",
];

export const START_STOCK: Record<StockType, number> = {
  log: 0,
  board: 24,
  stone: 16,
  fish: 0,
  meat: 0,
  grain: 0,
  flour: 0,
  water: 0,
  bread: 0,
  pig: 0,
  coal: 0,
  ironore: 0,
  iron: 0,
  goldore: 0,
  goldbar: 0,
  coin: 0,
  jewelry: 0,
  honey: 0,
  mead: 0,
  axe: 3,
  saw: 2,
  hammer: 4,
  pickaxe: 3,
  shovel: 3,
  rod: 2,
  bow: 1,
  scythe: 2,
  cleaver: 1,
  rollingpin: 1,
  // Ohne Zange kein Eisen und ohne Eisen keine Zange: nie mit 0 anfangen
  tongs: 2,
};

/** Spielwerte in Millisekunden bzw. Feldern pro Sekunde. Zum Balancieren hier ändern. */
export const BALANCE = {
  tickMs: 50,
  economyIntervalMs: 500,
  flagCapacity: 8,
  carrierSpeed: 1.6,
  workerSpeed: 1.8,
  buildTimePerMaterial: 3000,
  /** Planierer: Zeit, um eine Ecke um eine Höhenstufe zu verändern. */
  levelStepTime: 3000,
  maxRoadLength: 40,
  carrierIdleReturn: 2000,
  /** Steine pro Felsen. */
  stonesPerRock: 6,
  /** Wachstum vom Setzling zum Baum. */
  saplingGrowTime: 150_000,
  /** Wachstum vom gesäten zum reifen Feld. */
  fieldGrowTime: 90_000,
  /** Höchstzahl Felder um einen Bauernhof. */
  maxFieldsPerFarm: 6,
  fishChance: 0.7,
  huntChance: 0.55,
  /** Imker: Ertrag je Feld im Umkreis (Honig-Chance = Durchschnitt, begrenzt auf honeyMin bis honeyMax). */
  bloomMeadow: 0.5,
  bloomTree: 0.9,
  bloomField: 1.5,
  honeyMin: 0.05,
  honeyMax: 0.95,
  /** Einheiten Rohstoff je Bergfeld (Kohle, Eisen …), bevor es erschöpft ist. */
  resourcePerTile: 8,
};
