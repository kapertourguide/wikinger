/**
 * Spielstände im Browser (localStorage). Ein leerer 128 × 128-Spielstand hat etwa 90 KB,
 * der Browser erlaubt meist rund 5 MB: Platz für viele Spielstände.
 */
const INDEX_KEY = "wikinger:saves";
const PREFIX = "wikinger:save:";
export const AUTOSAVE_ID = "auto";
export const MAX_SLOTS = 12;

export interface SlotInfo {
  id: string;
  name: string;
  savedAt: string;
  /** Spielzeit in ms. */
  gameTime: number;
  seed: number;
}

function readIndex(): SlotInfo[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    return raw ? (JSON.parse(raw) as SlotInfo[]) : [];
  } catch {
    return [];
  }
}

function writeIndex(list: SlotInfo[]): void {
  localStorage.setItem(INDEX_KEY, JSON.stringify(list));
}

/** Alle Spielstände, der automatische zuerst, dann die neuesten. */
export function listSlots(): SlotInfo[] {
  return readIndex().sort((a, b) => {
    if (a.id === AUTOSAVE_ID) return -1;
    if (b.id === AUTOSAVE_ID) return 1;
    return b.savedAt.localeCompare(a.savedAt);
  });
}

/** Speichert einen Spielstand. Wirft einen Fehler mit verständlicher Meldung, wenn der Speicher voll ist. */
export function saveSlot(info: SlotInfo, json: string): void {
  const list = readIndex().filter((s) => s.id !== info.id);
  const manual = list.filter((s) => s.id !== AUTOSAVE_ID);
  if (info.id !== AUTOSAVE_ID && manual.length >= MAX_SLOTS) {
    throw new Error(`Höchstens ${MAX_SLOTS} Spielstände. Bitte einen alten löschen.`);
  }
  try {
    localStorage.setItem(PREFIX + info.id, json);
    writeIndex([...list, info]);
  } catch {
    throw new Error("Der Browser-Speicher ist voll. Bitte alte Spielstände löschen oder exportieren.");
  }
}

export function loadSlot(id: string): string | null {
  try {
    return localStorage.getItem(PREFIX + id);
  } catch {
    return null;
  }
}

export function deleteSlot(id: string): void {
  try {
    localStorage.removeItem(PREFIX + id);
    writeIndex(readIndex().filter((s) => s.id !== id));
  } catch {
    // Speicher nicht verfügbar: nichts zu tun
  }
}

export function newSlotId(): string {
  return `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Bietet einen Text als Datei zum Herunterladen an. */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Dateiname nur aus Buchstaben A–Z, Ziffern, Leerzeichen und - _ .
 * Umlaute werden umgeschrieben: Manche Browser verwerfen Download-Namen mit Umlauten und nennen die Datei dann „download“.
 */
export function safeFilename(name: string): string {
  const map: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
  return (
    name
      .normalize("NFC")
      .replace(/[äöüÄÖÜß]/g, (c) => map[c])
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9 ._-]/g, "")
      .trim()
      .replace(/\s+/g, " ") || "Spielstand"
  );
}
