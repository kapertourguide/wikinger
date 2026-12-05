import { BuildSize } from "../types";

/** Waren, die über Straßen getragen werden. */
export type WareType = "log" | "board" | "stone" | "fish" | "meat" | "grain" | "flour" | "water" | "bread" | "pig";
/** Werkzeuge liegen nur im Lager und werden beim Anstellen eines Arbeiters verbraucht. */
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
  | "rollingpin";
export type StockType = WareType | ToolType;

export const WARE_TYPES: WareType[] = ["log", "board", "stone", "fish", "meat", "grain", "flour", "water", "bread", "pig"];
export const TOOL_TYPES: ToolType[] = ["axe", "saw", "hammer", "pickaxe", "shovel", "rod", "bow", "scythe", "cleaver", "rollingpin"];

/** Transport-Vorrang: kleinere Zahl wird zuerst getragen. Baustoffe zuerst, damit Baustellen nicht warten. */
export const WARE_PRIORITY: Record<WareType, number> = {
  board: 0,
  stone: 1,
  log: 2,
  grain: 3,
  flour: 4,
  water: 5,
  pig: 6,
  fish: 7,
  meat: 8,
  bread: 9,
};

/** Nahrung für Außenposten, in dieser Reihenfolge bevorzugt, wenn gleich viel da ist. */
export const FOOD_TYPES: WareType[] = ["bread", "meat", "fish"];

/** Gebiet und Sieg (Version 1 ohne Militär). */
export const TERRITORY = {
  /** Radius des Langhauses. */
  hqRadius: 9,
  /** Radius eines Außenpostens nach der ersten Mahlzeit. */
  outpostStartRadius: 4,
  /** Alle so viele Mahlzeiten wächst der Radius um 1. */
  mealsPerRadius: 3,
  outpostMaxRadius: 8,
  /** Nahrungsvorrat eines Außenpostens. */
  foodCapacity: 4,
  /** Ein Außenposten isst alle so viele ms eine Nahrung. */
  mealInterval: 60_000,
  /** So lange ohne Nahrung, bis der Radius um 1 schrumpft (danach jeweils wieder so lange). */
  shrinkInterval: 90_000,
  /** Anteil des Landes (alle Felder außer Wasser), mit dem ein Reich gewinnt. */
  winShare: 0.5,
};

export const PLAYER_COLORS = [0x2f6fd6, 0xd04a3a, 0xe0b030, 0x8a4ac8];
export const PLAYER_NAMES = ["Du", "Ragnar", "Freydis", "Bjorn"];

/** Lager: Langhaus und Lagerhäuser. */
export const WAREHOUSE_TYPES: BuildingType[] = ["hq", "storehouse"];

/**
 * Verteilung knapper Waren: Welche Betriebe zuerst beliefert werden (Standard-Reihenfolge).
 * Nur Waren mit mehreren Verbrauchern; Baustellen werden immer vor Betrieben beliefert.
 */
export const DEFAULT_DISTRIBUTION: Partial<Record<WareType, BuildingType[]>> = {
  grain: ["mill", "pigfarm"],
  water: ["bakery", "pigfarm"],
};

/**
 * Lagerziel: Betriebe pausieren, wenn niemand ihre Ware braucht und im Lager (plus unterwegs dorthin)
 * schon so viel davon liegt. Verhindert, dass Straßen mit Waren verstopfen, die keiner will.
 */
export const STOCK_TARGET: Record<WareType, number> = {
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
};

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
  | "butcher";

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
};

/** Arbeit draußen in der Umgebung des Gebäudes. */
export type OutdoorKind = "woodcutter" | "forester" | "quarry" | "fisher" | "hunter" | "farmer";

/** Was die Arbeit draußen einbringt (der Förster pflanzt nur, Bauern säen auch ohne Bedarf). */
export const OUTDOOR_OUTPUT: Record<OutdoorKind, WareType | null> = {
  woodcutter: "log",
  forester: null,
  quarry: "stone",
  fisher: "fish",
  hunter: "meat",
  farmer: null,
};

export interface Recipe {
  in: Partial<Record<WareType, number>>;
  out: WareType;
  time: number;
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
  | "slaughterhouse";

export interface BuildingDef {
  name: string;
  size: BuildSize.Small | BuildSize.Medium | BuildSize.Large;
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
  /** Außenposten: braucht Nahrung (Fisch, Fleisch oder Brot) und beansprucht damit Land. */
  eatsFood?: boolean;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  hq: { name: "Langhaus", size: BuildSize.Large, cost: {}, job: null, inputs: {}, info: "Hauptquartier und Lager" },
  outpost: {
    name: "Außenposten",
    size: BuildSize.Small,
    cost: { board: 2, stone: 2 },
    job: "guard",
    inputs: {},
    eatsFood: true,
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
  axe: 3,
  saw: 2,
  hammer: 4,
  pickaxe: 2,
  shovel: 3,
  rod: 2,
  bow: 1,
  scythe: 2,
  cleaver: 1,
  rollingpin: 1,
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
  stonesPerRock: 4,
  /** Wachstum vom Setzling zum Baum. */
  saplingGrowTime: 150_000,
  /** Wachstum vom gesäten zum reifen Feld. */
  fieldGrowTime: 90_000,
  /** Höchstzahl Felder um einen Bauernhof. */
  maxFieldsPerFarm: 6,
  fishChance: 0.7,
  huntChance: 0.55,
};
