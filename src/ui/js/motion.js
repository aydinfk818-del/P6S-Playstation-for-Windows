// Everything that moves by script: one frame loop, the gliding highlight and smooth scrolling.
import { Spring, scrollFor } from './spring.js';

const jobs = [];
let running = false;
let prev = 0;
let calm = false; // "Reduce motion"
export let rem = 10;

const measure = () => { rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 10; };
addEventListener('resize', () => { measure(); nudge(); });

/** Runs `fn(dt)` before every frame, in the order they were added. */
export const everyFrame = (fn) => jobs.push(fn);
const tick = (dt) => { for (const j of jobs) j(calm ? 5 : dt); };

function frame(now) {
  if (!running) return;
  const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
  prev = now;
  tick(dt);
  requestAnimationFrame(frame);
}
export function run(on) {
  if (on === running) return;
  running = on;
  measure();
  if (on) { prev = performance.now(); requestAnimationFrame(frame); }
}
/** Puts everything in its final place at once while the loop is off (P6S is not in front). */
export function nudge() { if (!running) tick(5); }
export const setCalm = (on) => { calm = on; };
export const isCalm = () => calm;

export const EASE = 'cubic-bezier(.16, 1, .3, 1)';
/** A one-off animation on the graphics card; skipped with "Reduce motion". */
export const animate = (el, frames, opts) => el.animate(frames, { easing: EASE, fill: 'backwards', ...opts, ...(calm && { duration: 1, delay: 0 }) });
/** A small dip when something is pressed. */
export const press = (el) => { if (!calm) el?.animate?.([{ scale: 1 }, { scale: 0.955, offset: 0.3 }, { scale: 1 }], { duration: 240, easing: 'ease-out' }); };

/* ------------------------------------------------------------ Highlight -- */

const KEYS = ['x', 'y', 'w', 'h'];
const size = (v, fallback) => (v ? parseFloat(v) * (v.endsWith('rem') ? rem : 1) : fallback * rem);

/** Describes the outline an element wants, from its --r (corner), --gap and --solid values. */
function outline(el) {
  if (!el?.isConnected || el.matches('.user')) return null; // users have their own, larger ring
  const box = el.querySelector(':scope > .pic') || el;
  const css = getComputedStyle(box);
  const get = (n) => css.getPropertyValue(n).trim();
  const clip = el.closest('.scroll');
  return {
    key: el, clip, solid: get('--solid') === '1', gap: size(get('--gap'), 0.5),
    corner: get('--r') === '50%' ? Infinity : size(get('--r'), 1.2),
    rect: () => box.getBoundingClientRect()
  };
}

/**
 * One ring for the whole app. It follows its target exactly and adds a leftover
 * distance that springs down to zero, so it glides even while the page scrolls.
 */
export const ring = {
  mount(el) {
    this.el = el;
    this.inner = el.firstElementChild;
    this.glow = el.querySelector('i');
    this.off = Object.fromEntries(KEYS.map((k) => [k, new Spring(0, { speed: 25, rest: 0.1 })]));
    this.corner = new Spring(0, { speed: 25, rest: 0.1 });
    this.at = { x: 0, y: 0, w: 0, h: 0 };
    this.t = null;
    everyFrame((dt) => this.tick(dt));
  },

  measure(t) {
    const r = t.rect();
    const edge = t.gap + 0.3 * rem;
    return { x: r.x - edge, y: r.y - edge, w: r.width + edge * 2, h: r.height + edge * 2, edge, empty: !r.width };
  },

  /** `target` is an element, or { key, rect(), corner, gap }. `owner` is the layer it is on. */
  to(target, owner) {
    if (target && this.t?.key === (target.key || target) && this.owner === owner) return;
    const t = target && (target.rect ? target : outline(target));
    const same = this.owner === owner;
    this.owner = owner;
    if (!t) { this.t = null; this.el.classList.remove('on'); return; }
    const glide = same && !!this.t && this.el.classList.contains('on');
    const r = this.measure(t);
    const corner = Math.min(r.w, r.h, 2 * (t.corner + r.edge)) / 2;
    this.t = t;
    if (glide) {
      for (const k of KEYS) { this.off[k].x = this.at[k] - r[k]; this.off[k].to = 0; }
      this.corner.to = corner;
    } else {
      for (const k of KEYS) this.off[k].jump(0);
      this.corner.jump(corner);
      animate(this.inner, [{ opacity: 0, transform: 'scale(1.05)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 50 });
    }
    const across = Math.ceil(Math.hypot(Math.max(r.w, this.at.w), Math.max(r.h, this.at.h)) * 1.15); // room to spare: the target may still be zooming in
    this.glow.style.width = this.glow.style.height = `${across}px`;
    this.el.classList.toggle('solid', !!t.solid);
    this.el.classList.add('on');
    nudge();
  },

  /** A small bump in a direction, when there is nothing further that way. */
  bump(dir) {
    const [k, s] = { left: ['x', -1], right: ['x', 1], up: ['y', -1], down: ['y', 1] }[dir];
    this.off[k].v += s * 46 * rem;
  },

  tick(dt) {
    if (!this.t) return;
    const r = this.measure(this.t);
    if (r.empty) return; // its element was just redrawn; the new one arrives in a moment
    let moving = this.corner.step(dt);
    for (const k of KEYS) if (this.off[k].step(dt)) moving = true;
    const a = this.at;
    const s = this.el.style;
    const snap = moving ? (v) => v : Math.round; // sharp edges once it has arrived
    const x = snap(r.x + this.off.x.x); const y = snap(r.y + this.off.y.x);
    const w = snap(r.w + this.off.w.x); const h = snap(r.h + this.off.h.x);
    if (x !== a.x || y !== a.y) s.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (w !== a.w) s.width = `${w}px`;
    if (h !== a.h) s.height = `${h}px`;
    if (this.corner.x !== this.drawnCorner) { this.drawnCorner = this.corner.x; s.borderRadius = `${this.corner.x}px`; }
    this.at = { x, y, w, h };
    if (this.t.clip) { // hide it when its item was scrolled out of the list
      const c = this.t.clip.getBoundingClientRect();
      const mid = r.y + r.h / 2;
      this.el.classList.toggle('lost', mid < c.top || mid > c.bottom);
    } else this.el.classList.remove('lost');
  }
};

/* ------------------------------------------------------------ Scrolling -- */

const scrolls = new Map(); // element -> { spring, last }

function aimScroll(box, to, instant) {
  const max = box.scrollHeight - box.clientHeight;
  const y = Math.min(max, Math.max(0, to));
  if (instant || calm) { scrolls.delete(box); box.scrollTop = y; return; }
  let s = scrolls.get(box);
  if (!s) scrolls.set(box, (s = { spring: new Spring(box.scrollTop, { speed: 17, rest: 0.4 }), last: box.scrollTop }));
  s.spring.to = y;
  nudge();
}
const heading = (box) => scrolls.get(box)?.spring.to ?? box.scrollTop;

export const scrollBy = (box, by) => aimScroll(box, heading(box) + by);

/** Scrolls the list an element is in, just far enough to show it. */
export function reveal(el, instant) {
  const box = el.closest('.scroll');
  if (!box) return;
  const r = el.getBoundingClientRect();
  const css = getComputedStyle(el);
  aimScroll(box, scrollFor({
    top: r.top - box.getBoundingClientRect().top + box.scrollTop, height: r.height, before: parseFloat(css.scrollMarginTop) || 0, after: parseFloat(css.scrollMarginBottom) || 0,
    view: box.clientHeight, at: heading(box), max: box.scrollHeight - box.clientHeight
  }), instant);
}

/** Added first, so the highlight reads positions after the page has scrolled. */
export function startScrolling() {
  everyFrame((dt) => {
    for (const [box, s] of scrolls) {
      if (!box.isConnected || Math.abs(box.scrollTop - s.last) > 2) { scrolls.delete(box); continue; } // gone, or the mouse wheel took over
      s.spring.step(dt);
      box.scrollTop = s.spring.x;
      s.last = box.scrollTop;
      if (s.spring.still) scrolls.delete(box);
    }
  });
}
