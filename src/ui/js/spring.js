// The maths behind movement. No page access here, so it can be tested on its own.

/**
 * A value that eases toward `to`. It keeps its speed when `to` changes, so quick
 * presses blend into one motion, and it gives the same result at any frame rate.
 */
export class Spring {
  constructor(x = 0, { speed = 18, rest = 0.05 } = {}) {
    Object.assign(this, { x, to: x, v: 0, speed, rest });
  }
  get still() { return this.x === this.to && this.v === 0; }
  jump(x) { this.x = this.to = x; this.v = 0; }

  /** Moves on by `dt` seconds. Returns false when it was already at rest. */
  step(dt) {
    if (this.still) return false;
    const w = this.speed;
    const d = this.x - this.to;
    const k = this.v + w * d;
    const e = Math.exp(-w * dt);
    this.x = this.to + (d + k * dt) * e;
    this.v = (this.v - w * k * dt) * e;
    if (Math.abs(this.x - this.to) < this.rest && Math.abs(this.v) < this.rest * w) this.jump(this.to);
    return true;
  }
}

export const TILE = { left: 16.8, big: 17.8, small: 10.6, pitch: 11.5, step: 19.1 }; // rem

/** Where a home tile sits, and how large it is, when it is `d` places from the highlight. */
export function tileSpot(d) {
  const x = TILE.left + (d <= 0 ? d * TILE.pitch : d < 1 ? d * TILE.step : TILE.step + (d - 1) * TILE.pitch);
  const size = TILE.small + (TILE.big - TILE.small) * Math.max(0, 1 - Math.abs(d));
  return { x, scale: size / TILE.big };
}

/** The scroll position that brings an item fully into view, moving as little as possible. */
export function scrollFor({ top, height, before = 0, after = 0, view, at, max }) {
  let to = at;
  if (top - before < at) to = top - before;
  else if (top + height + after > at + view) to = top + height + after - view;
  return Math.min(max, Math.max(0, to));
}
