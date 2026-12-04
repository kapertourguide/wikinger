import type { Camera } from "../render/Camera";

export interface InputHandlers {
  /** Kurzer Klick oder Tipp ohne Ziehen. */
  /** pointerType: "mouse", "touch" oder "pen". */
  onTap(sx: number, sy: number, pointerType: string): void;
  /** Maus bewegt sich ohne gedrückte Taste (nur Desktop). null = Maus hat das Spielfeld verlassen. */
  onHover(sx: number | null, sy: number | null): void;
  onKey(key: string): void;
}

/** Ab so vielen Pixeln Bewegung gilt ein Druck als Ziehen statt Tippen. */
const DRAG_THRESHOLD = 8;
const KEY_PAN_SPEED = 700; // Bildschirmpixel pro Sekunde

/**
 * Maus, Touch und Tastatur in einem:
 * - Ein Finger / linke Maustaste ziehen → Karte verschieben
 * - Zwei Finger → zoomen und verschieben
 * - Mausrad → zoomen zur Mausposition
 * - Pfeiltasten / WASD → verschieben, + / − → zoomen
 */
export class InputController {
  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number } | null = null;
  private dragging = false;
  private gestureHadTwoFingers = false;
  private pinchDist = 0;
  private pinchMid = { x: 0, y: 0 };
  private keys = new Set<string>();

  constructor(
    private readonly el: HTMLElement,
    private readonly camera: Camera,
    private readonly handlers: InputHandlers,
  ) {
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointercancel", this.onPointerUp);
    el.addEventListener("pointerleave", this.onPointerLeave);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", () => this.keys.clear());
  }

  /** Jedes Bild aufrufen: Tastatur-Verschiebung. */
  update(deltaMs: number): void {
    const step = (KEY_PAN_SPEED * deltaMs) / 1000;
    let dx = 0;
    let dy = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a")) dx += step;
    if (this.keys.has("arrowright") || this.keys.has("d")) dx -= step;
    if (this.keys.has("arrowup") || this.keys.has("w")) dy += step;
    if (this.keys.has("arrowdown") || this.keys.has("s")) dy -= step;
    if (dx || dy) this.camera.panBy(dx, dy);
  }

  private local(e: PointerEvent | WheelEvent) {
    const rect = this.el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) return;
    this.el.setPointerCapture(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);

    if (this.pointers.size === 1) {
      this.dragStart = p;
      this.dragging = false;
      this.gestureHadTwoFingers = false;
    } else if (this.pointers.size === 2) {
      this.gestureHadTwoFingers = true;
      this.startPinch();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const p = this.local(e);

    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType === "mouse") this.handlers.onHover(p.x, p.y);
      return;
    }

    const prev = this.pointers.get(e.pointerId)!;
    this.pointers.set(e.pointerId, p);

    if (this.pointers.size === 1 && this.dragStart) {
      if (!this.dragging && Math.hypot(p.x - this.dragStart.x, p.y - this.dragStart.y) > DRAG_THRESHOLD) {
        this.dragging = true;
        // Die bisher aufgelaufene Strecke nachholen, damit die Karte nicht springt
        this.camera.panBy(p.x - this.dragStart.x, p.y - this.dragStart.y);
        return;
      }
      if (this.dragging) this.camera.panBy(p.x - prev.x, p.y - prev.y);
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (this.pinchDist > 0) this.camera.zoomAt(mid.x, mid.y, dist / this.pinchDist);
      this.camera.panBy(mid.x - this.pinchMid.x, mid.y - this.pinchMid.y);
      this.pinchDist = dist;
      this.pinchMid = mid;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    const wasSingle = this.pointers.size === 1;
    this.pointers.delete(e.pointerId);

    if (wasSingle && !this.dragging && !this.gestureHadTwoFingers && e.type === "pointerup") {
      this.handlers.onTap(p.x, p.y, e.pointerType);
    }
    if (this.pointers.size === 1) {
      // Von zwei Fingern zurück auf einen: weiter verschieben, aber kein Tipp mehr auslösen
      const [rest] = [...this.pointers.values()];
      this.dragStart = rest;
      this.dragging = true;
    }
    if (this.pointers.size === 0) {
      this.dragStart = null;
      this.dragging = false;
    }
  };

  private onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !this.pointers.has(e.pointerId)) this.handlers.onHover(null, null);
  };

  private startPinch() {
    const [a, b] = [...this.pointers.values()];
    this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    this.pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = this.local(e);
    // Touchpads liefern viele kleine Schritte, Mausräder wenige große
    const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    this.camera.zoomAt(p.x, p.y, Math.exp(-delta * 0.0015));
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === "+" || key === "=") this.camera.zoomAt(this.camera.screenW / 2, this.camera.screenH / 2, 1.25);
    else if (key === "-") this.camera.zoomAt(this.camera.screenW / 2, this.camera.screenH / 2, 0.8);
    else this.keys.add(key);
    this.handlers.onKey(key);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };
}
