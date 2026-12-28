import { AUTOSAVE_ID, deleteSlot, downloadText, listSlots, loadSlot, safeFilename, type SlotInfo } from "../game/saveSlots";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface SaveMenuActions {
  /** Aktuellen Stand unter diesem Namen speichern (neuer Platz). */
  save(name: string): Promise<void>;
  /** Spielstand-JSON laden; wirft bei Fehlern. */
  load(json: string): void;
  /** Spiel anhalten, solange das Menü offen ist. */
  setPaused(paused: boolean): void;
  toast(text: string): void;
}

function formatTime(ms: number): string {
  const min = Math.floor(ms / 60000);
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Menüfenster: Spielstände speichern, laden, löschen, exportieren und importieren. */
export class SaveMenu {
  private readonly root = $<HTMLDivElement>("menu");
  private readonly list = $<HTMLDivElement>("save-list");
  private readonly nameInput = $<HTMLInputElement>("save-name");
  private readonly fileInput = $<HTMLInputElement>("file-import");

  constructor(private readonly actions: SaveMenuActions) {
    $<HTMLButtonElement>("btn-save").addEventListener("click", () => this.saveNow());
    this.nameInput.addEventListener("keydown", (e) => {
      e.stopPropagation(); // Tippen im Namensfeld soll nicht die Karte steuern
      if (e.key === "Enter") this.saveNow();
      if (e.key === "Escape") this.close();
    });
    $<HTMLButtonElement>("btn-menu-close").addEventListener("click", () => this.close());
    $<HTMLButtonElement>("btn-import").addEventListener("click", () => this.fileInput.click());
    this.fileInput.addEventListener("change", () => this.importFile());
    this.root.addEventListener("click", (e) => {
      if (e.target === this.root) this.close(); // Klick neben das Fenster
    });
  }

  get isOpen(): boolean {
    return !this.root.classList.contains("hidden");
  }

  open(): void {
    this.root.classList.remove("hidden");
    this.actions.setPaused(true);
    this.nameInput.value = "";
    this.render();
  }

  close(): void {
    this.root.classList.add("hidden");
    this.actions.setPaused(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private saving = false;

  private async saveNow(): Promise<void> {
    if (this.saving) return; // Doppelklick
    this.saving = true;
    const name = this.nameInput.value.trim() || `Spielstand ${new Date().toLocaleString("de-DE")}`;
    try {
      await this.actions.save(name);
      this.actions.toast(`Gespeichert: ${name}`);
      this.nameInput.value = "";
      this.render();
    } catch (e) {
      this.actions.toast((e as Error).message);
    } finally {
      this.saving = false;
    }
  }

  private async loadSlot(slot: SlotInfo): Promise<void> {
    const json = await loadSlot(slot.id);
    if (!json) {
      this.actions.toast("Spielstand nicht gefunden");
      return;
    }
    try {
      this.actions.load(json);
      this.actions.toast(`Geladen: ${slot.name}`);
      this.close();
    } catch (e) {
      this.actions.toast((e as Error).message);
    }
  }

  private async exportSlot(slot: SlotInfo): Promise<void> {
    const json = await loadSlot(slot.id);
    if (!json) {
      this.actions.toast("Spielstand nicht gefunden");
      return;
    }
    const date = slot.savedAt.slice(0, 10);
    downloadText(`${safeFilename(`Wikinger ${slot.name} ${date}`)}.json`, json);
  }

  private importFile(): void {
    const file = this.fileInput.files?.[0];
    this.fileInput.value = "";
    if (!file) return;
    file.text().then(
      (json) => {
        try {
          this.actions.load(json);
          this.actions.toast(`Geladen: ${file.name}`);
          this.close();
        } catch (e) {
          this.actions.toast((e as Error).message);
        }
      },
      () => this.actions.toast("Datei konnte nicht gelesen werden"),
    );
  }

  private render(): void {
    const slots = listSlots();
    if (!slots.length) {
      this.list.textContent = "Noch keine Spielstände.";
      return;
    }
    this.list.replaceChildren(
      ...slots.map((slot) => {
        const row = document.createElement("div");
        row.className = "save-row";
        const info = document.createElement("div");
        info.className = "save-info";
        const name = document.createElement("div");
        name.className = "save-name";
        name.textContent = slot.id === AUTOSAVE_ID ? `${slot.name} (automatisch)` : slot.name;
        const meta = document.createElement("div");
        meta.className = "save-meta";
        meta.textContent = `${formatDate(slot.savedAt)} · Spielzeit ${formatTime(slot.gameTime)} · Seed ${slot.seed}`;
        info.append(name, meta);
        const button = (label: string, fn: () => void, cls = "") => {
          const b = document.createElement("button");
          b.textContent = label;
          if (cls) b.className = cls;
          b.addEventListener("click", fn);
          return b;
        };
        row.append(
          info,
          button("Laden", () => this.loadSlot(slot)),
          button("Export", () => this.exportSlot(slot)),
          button(
            "Löschen",
            () => {
              if (!confirm(`„${slot.name}“ löschen?`)) return;
              void deleteSlot(slot.id);
              this.render();
            },
            "danger",
          ),
        );
        return row;
      }),
    );
  }
}
