/**
 * Spielstände im Browser. Ein Spielstand hat je nach Karte und Spieldauer etwa 100 bis 700 KB.
 * - Liste (Namen, Daten) und Autosave: localStorage. Meist nur rund 5 MB, dafür wird sofort geschrieben.
 * - Manuelle Spielstände: IndexedDB, dort ist viel mehr Platz.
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

// ---------------------------------------------------------------- IndexedDB (manuelle Spielstände)

const DB_NAME = "wikinger";
const STORE = "saves";
let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      // Schließt der Browser die Verbindung, beim nächsten Zugriff neu öffnen
      req.result.onclose = () => (dbPromise = null);
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

/** Eine Aktion in eigener Transaktion; fertig erst, wenn der Browser sie abgeschlossen hat. */
async function dbRun<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error ?? req.error);
  });
}

const FULL = "Der Browser-Speicher ist voll. Bitte alte Spielstände löschen oder exportieren.";

/** Automatischer Spielstand: sofort und ohne Warten, damit er auch beim Schließen der Seite sicher ankommt. */
export function saveAuto(info: SlotInfo, json: string): void {
  try {
    localStorage.setItem(PREFIX + AUTOSAVE_ID, json);
    writeIndex([...readIndex().filter((s) => s.id !== AUTOSAVE_ID), info]);
  } catch {
    throw new Error(FULL);
  }
}

/** Speichert einen Spielstand. Wirft einen Fehler mit verständlicher Meldung, wenn der Speicher voll ist. */
export async function saveSlot(info: SlotInfo, json: string): Promise<void> {
  const others = readIndex().filter((s) => s.id !== info.id && s.id !== AUTOSAVE_ID);
  if (others.length >= MAX_SLOTS) {
    throw new Error(`Höchstens ${MAX_SLOTS} Spielstände. Bitte einen alten löschen.`);
  }
  try {
    try {
      await dbRun("readwrite", (s) => s.put(json, info.id));
    } catch {
      localStorage.setItem(PREFIX + info.id, json); // ohne IndexedDB (manche Privat-Modi) wie früher
    }
    // Erst jetzt lesen: Während des Wartens kann sich die Liste geändert haben
    writeIndex([...readIndex().filter((s) => s.id !== info.id), info]);
  } catch {
    await removeData(info.id);
    throw new Error(FULL);
  }
}

export function loadAuto(): string | null {
  try {
    return localStorage.getItem(PREFIX + AUTOSAVE_ID);
  } catch {
    return null;
  }
}

export async function loadSlot(id: string): Promise<string | null> {
  try {
    // Autosave und noch nicht umgezogene Stände liegen im localStorage
    return localStorage.getItem(PREFIX + id) ?? ((await dbRun("readonly", (s) => s.get(id))) as string | undefined) ?? null;
  } catch {
    return null;
  }
}

async function removeData(id: string): Promise<void> {
  try {
    localStorage.removeItem(PREFIX + id);
    if (id !== AUTOSAVE_ID) await dbRun("readwrite", (s) => s.delete(id));
  } catch {
    // Speicher nicht verfügbar: nichts zu tun
  }
}

export async function deleteSlot(id: string): Promise<void> {
  try {
    writeIndex(readIndex().filter((s) => s.id !== id));
  } catch {
    // Speicher nicht verfügbar: nichts zu tun
  }
  await removeData(id);
}

/** Beim Start: manuelle Spielstände aus dem localStorage (frühere Versionen) nach IndexedDB umziehen. */
export async function migrateSlots(): Promise<void> {
  for (const { id } of readIndex()) {
    if (id === AUTOSAVE_ID) continue;
    try {
      const json = localStorage.getItem(PREFIX + id);
      if (json === null) continue;
      await dbRun("readwrite", (s) => s.put(json, id));
      // Inzwischen gelöscht? Dann auch die Kopie entfernen
      if (localStorage.getItem(PREFIX + id) === null) await removeData(id);
      else localStorage.removeItem(PREFIX + id); // erst löschen, wenn die Kopie sicher liegt
    } catch {
      return; // bleibt im localStorage und ist dort weiter ladbar
    }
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
