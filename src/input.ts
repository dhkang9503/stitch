import { directionOf, directions, rhythm } from './pattern';

export function swipeDirection(dx: number, dy: number) {
  const distance = Math.hypot(dx, dy);
  if (distance < rhythm.swipeMinPx) return;
  const direction = directionOf(dx, dy);
  const [x, y] = directions[direction].vector;
  if ((x * dx + y * dy) / distance < Math.cos(rhythm.swipeConeDeg * Math.PI / 180)) return;
  return direction;
}

interface PointerCallbacks {
  enabled: () => boolean;
  down: (time: number) => boolean;
  swipe: (time: number, dx: number, dy: number) => boolean;
  release: (time: number, downTime: number, moved: boolean) => void;
  drag: (dx: number, dy: number) => void;
}

export class PointerInput {
  private active?: { id: number; x: number; y: number; time: number; used: boolean; moved: boolean };

  constructor(private surface: HTMLElement, private callbacks: PointerCallbacks) {
    surface.addEventListener('pointerdown', this.down);
    surface.addEventListener('pointermove', this.move);
    surface.addEventListener('pointerup', this.up);
    surface.addEventListener('pointercancel', this.cancel);
    surface.addEventListener('lostpointercapture', this.cancel);
    surface.addEventListener('contextmenu', event => {
      if (this.callbacks.enabled()) event.preventDefault();
    });
  }

  reset() {
    if (this.active && this.surface.hasPointerCapture(this.active.id)) {
      this.surface.releasePointerCapture(this.active.id);
    }
    this.active = undefined;
    this.callbacks.drag(0, 0);
  }

  private down = (event: PointerEvent) => {
    if (!this.callbacks.enabled() || this.active || !event.isPrimary || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
    this.surface.setPointerCapture(event.pointerId);
    this.active = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      used: this.callbacks.down(event.timeStamp), moved: false,
    };
  };

  private sample(event: PointerEvent) {
    const active = this.active;
    if (!active || active.used) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    active.moved ||= Math.hypot(dx, dy) >= rhythm.swipeMinPx;
    this.callbacks.drag(dx, dy);
    if (swipeDirection(dx, dy)) {
      active.used = this.callbacks.swipe(event.timeStamp, dx, dy);
    }
  }

  private move = (event: PointerEvent) => {
    if (event.pointerId !== this.active?.id) return;
    const samples = event.getCoalescedEvents?.() ?? [];
    for (const sample of samples) this.sample(sample);
    // The dispatch event also covers browsers that provide no coalesced samples.
    const last = samples.at(-1);
    if (!last || last.clientX !== event.clientX || last.clientY !== event.clientY) this.sample(event);
  };

  private up = (event: PointerEvent) => {
    const active = this.active;
    if (!active || event.pointerId !== active.id) return;
    this.sample(event);
    if (!active.used) this.callbacks.release(event.timeStamp, active.time, active.moved);
    this.reset();
  };

  private cancel = (event: PointerEvent) => {
    if (event.pointerId === this.active?.id) this.reset();
  };
}
