export enum Terrain {
  Water = 0,
  Sand = 1,
  Meadow = 2,
  Forest = 3,
  Swamp = 4,
  Mountain = 5,
}

export enum MapObject {
  None = 0,
  Tree = 1,
  Rock = 2,
  /** Junger Baum vom Förster, wird nach einer Weile zum Baum. */
  Sapling = 3,
  /** Frisch gesätes Getreidefeld. */
  Field = 4,
  /** Reifes Feld, bereit zur Ernte. */
  FieldRipe = 5,
}

export enum Resource {
  None = 0,
  Coal = 1,
  Iron = 2,
  Gold = 3,
  Granite = 4,
}

/** Was auf einem Feld gebaut werden darf. */
export enum BuildSize {
  None = 0,
  Flag = 1,
  Small = 2,
  Medium = 3,
  Large = 4,
  Mine = 5,
}

export const TERRAIN_NAMES: Record<Terrain, string> = {
  [Terrain.Water]: "Wasser",
  [Terrain.Sand]: "Sand",
  [Terrain.Meadow]: "Wiese",
  [Terrain.Forest]: "Wald",
  [Terrain.Swamp]: "Sumpf",
  [Terrain.Mountain]: "Berg",
};

export const OBJECT_NAMES: Record<MapObject, string> = {
  [MapObject.None]: "–",
  [MapObject.Tree]: "Baum",
  [MapObject.Rock]: "Felsen",
  [MapObject.Sapling]: "Setzling",
  [MapObject.Field]: "Getreidefeld (wächst)",
  [MapObject.FieldRipe]: "Getreidefeld (reif)",
};

export const RESOURCE_NAMES: Record<Resource, string> = {
  [Resource.None]: "–",
  [Resource.Coal]: "Kohle",
  [Resource.Iron]: "Eisen",
  [Resource.Gold]: "Gold",
  [Resource.Granite]: "Granit",
};

export const BUILD_SIZE_NAMES: Record<BuildSize, string> = {
  [BuildSize.None]: "nicht baubar",
  [BuildSize.Flag]: "nur Flagge",
  [BuildSize.Small]: "klein",
  [BuildSize.Medium]: "mittel",
  [BuildSize.Large]: "groß",
  [BuildSize.Mine]: "Mine",
};
