import { BuildSize } from "../types";

/** Waren, die über Straßen getragen werden. */
export type WareType = "log" | "board" | "stone";
/** Werkzeuge liegen nur im Lager und werden beim Anstellen eines Arbeiters verbraucht. */
export type ToolType = "axe" | "saw" | "hammer";
export type StockType = WareType | ToolType;

export const WARE_TYPES: WareType[] = ["log", "board", "stone"];

export const STOCK_NAMES: Record<StockType, string> = {
  log: "Baumstämme",
  board: "Bretter",
  stone: "Steine",
  axe: "Äxte",
  saw: "Sägen",
  hammer: "Hämmer",
};

export type Job = "carrier" | "builder" | "woodcutter" | "sawyer";

export const JOB_NAMES: Record<Job, string> = {
  carrier: "Träger",
  builder: "Bauarbeiter",
  woodcutter: "Holzfäller",
  sawyer: "Schreiner",
};

export const JOB_TOOLS: Partial<Record<Job, ToolType>> = {
  builder: "hammer",
  woodcutter: "axe",
  sawyer: "saw",
};

export type BuildingType = "hq" | "woodcutter" | "sawmill";

export interface BuildingDef {
  name: string;
  size: BuildSize.Small | BuildSize.Medium | BuildSize.Large;
  cost: Partial<Record<WareType, number>>;
  job: Job | null;
  /** Eingangslager, das das Gebäude vorrätig halten will. */
  inputs: Partial<Record<WareType, number>>;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  hq: { name: "Langhaus", size: BuildSize.Large, cost: {}, job: null, inputs: {} },
  woodcutter: { name: "Holzfäller", size: BuildSize.Small, cost: { board: 2 }, job: "woodcutter", inputs: {} },
  sawmill: { name: "Sägewerk", size: BuildSize.Medium, cost: { board: 2, stone: 2 }, job: "sawyer", inputs: { log: 2 } },
};

/** Was der Spieler über das Baumenü setzen darf (das Langhaus steht von Anfang an). */
export const PLAYER_BUILDINGS: BuildingType[] = ["woodcutter", "sawmill"];

export const START_STOCK: Record<StockType, number> = {
  log: 0,
  board: 14,
  stone: 10,
  axe: 2,
  saw: 1,
  hammer: 3,
};

/** Spielwerte in Millisekunden bzw. Feldern pro Sekunde. Zum Balancieren hier ändern. */
export const BALANCE = {
  tickMs: 50,
  economyIntervalMs: 500,
  flagCapacity: 8,
  carrierSpeed: 1.6,
  workerSpeed: 1.8,
  buildTimePerMaterial: 3000,
  chopTime: 4000,
  sawTime: 5000,
  woodcutterRest: 2500,
  woodcutterRadius: 6,
  maxRoadLength: 40,
  carrierIdleReturn: 2000,
};
