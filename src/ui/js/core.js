// Shared state, element helper, layer stack, focus movement, hints and toasts.
import { icons, glyph, avatar } from './art.js';
import { play } from './sound.js';
import { ring, reveal, scrollBy, press, animate } from './motion.js';

export const app = { state: null, input: null, backdrop: null, screens: {} };
export const call = (...a) => window.bridge.call(...a);

/** Calls the main process and shows any problem as a toast. Returns undefined on failure. */
export async function tryCall(...a) {
  try { return await call(...a); } catch (e) { play('error'); toast('info', e.message); return undefined; }
}

/** h('div.card.big', { act, title }, ...children) */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'act') { el._act = v; el.dataset.f ??= ''; } else if (k === 'adj') { el._adj = v; el.dataset.f ??= ''; } else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
export const icon = (name, cls = '') => h(`i.icon${cls ? '.' + cls : ''}`, { html: icons[name] || '', 'aria-hidden': 'true' });
export const face = (p) => (p?.picture ? h('span.face', null, h('img', { src: p.picture, alt: '' })) : h('span.face', { html: avatar(p?.avatar) }));

export const me = () => app.state.profiles.find((p) => p.id === app.state.activeProfile) || null;
export const isFav = (id) => !!me()?.favorites.includes(id);
export const isHidden = (id) => !!me()?.hidden.includes(id);
export const gameById = (id) => app.state.games.find((g) => g.id === id);

/* --------------------------------------------------------------- Format -- */

export const SOURCE = { steam: 'Steam', epic: 'Epic', xbox: 'Xbox', gog: 'GOG', ubisoft: 'Ubisoft', ea: 'EA', battlenet: 'Battle.net', riot: 'Riot', roblox: 'Roblox', custom: 'PC' };

export function duration(sec) {
  const m = Math.round(sec / 60);
  if (sec > 0 && m < 1) return 'Under 1m';
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
export function when(ms) {
  if (!ms) return 'Not played yet';
  const midnight = new Date().setHours(0, 0, 0, 0);
  const days = Math.ceil((midnight - ms) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'Last week';
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
}
export const gigabytes = (b) => (b >= 1e9 ? `${(b / 1024 ** 3).toFixed(b >= 1e11 ? 0 : 1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
export const time = (d = new Date()) => d.toLocaleTimeString('en-GB', app.state?.settings.clock24 === false ? { hour: 'numeric', minute: '2-digit', hour12: true } : { hour: '2-digit', minute: '2-digit' }).replace(/ ?([ap]m)/i, (_, x) => ` ${x.toUpperCase()}`);

/* ---------------------------------------------------------------- Tiles -- */

/** Square artwork for a game, with a drawn stand-in when it has none. */
export function tileArt(g) {
  const src = g.tile || g.cover;
  if (src) return h('span.art', null, h(g.fit ? 'img.fit' : 'img', { src, alt: '', draggable: 'false' }));
  let hue = 0;
  for (const c of g.name) hue = (hue * 31 + c.charCodeAt(0)) % 360;
  return h('span.art.drawn', { style: `--hue:${hue}` },
    g.icon ? h('img.ico', { src: g.icon, alt: '', draggable: 'false' }) : h('b', null, g.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()));
}
export function mediaArt(m) {
  return h('span.art.media', { style: `--c:${m.color || '#333a4d'}` }, m.icon ? h(m.iconFull ? 'img' : 'img.ico', { src: m.icon, alt: '', draggable: 'false' }) : h('b.word', null, m.name));
}

/* ---------------------------------------------------------------- Focus -- */

const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Moves a highlight between [data-f] elements by where they are on screen. */
export class Area {
  constructor(root, { onFocus, edge } = {}) {
    this.root = root; this.onFocus = onFocus; this.edge = edge; this.cur = null;
    root._area = this;
  }
  get all() { return [...this.root.querySelectorAll('[data-f]')].filter((e) => e.offsetParent !== null && !e.hasAttribute('disabled')); }

  focus(el, { quiet, instant, pan, soft } = {}) {
    if (!el || el === this.cur && el.classList.contains('focus')) return;
    this.cur?.classList.remove('focus');
    this.cur = el;
    el.classList.add('focus');
    reveal(el, instant);
    if (!quiet) play('move', { pan, soft });
    this.onFocus?.(el);
    aim();
  }
  first(sel) { this.focus((sel && this.root.querySelector(sel)) || this.all[0], { quiet: true, instant: true }); }

  /** Keeps a valid highlight after the content was redrawn. */
  keep(sel) { if (!this.cur?.isConnected || this.cur.offsetParent === null) { this.cur = null; this.first(sel); } }

  move(dir, soft) {
    if (!this.cur?.isConnected) { this.first(); return true; }
    const from = this.cur.getBoundingClientRect();
    const a = center(from);
    const flat = dir === 'left' || dir === 'right';
    const sign = dir === 'right' || dir === 'down' ? 1 : -1;
    let best = null; let bestScore = Infinity;
    for (const el of this.all) {
      if (el === this.cur) continue;
      const r = el.getBoundingClientRect();
      const b = center(r);
      const along = flat ? (b.x - a.x) * sign : (b.y - a.y) * sign;
      if (along < 4) continue;
      const overlap = flat ? Math.min(from.bottom, r.bottom) - Math.max(from.top, r.top) : Math.min(from.right, r.right) - Math.max(from.left, r.left);
      if (flat && overlap <= 0) continue; // sideways moves stay on the row
      const gap = flat ? (sign > 0 ? r.left - from.right : from.left - r.right) : (sign > 0 ? r.top - from.bottom : from.top - r.bottom);
      const off = overlap > 0 ? 0 : -overlap;
      const score = Math.max(0, gap) + off * 2.2 + Math.abs(flat ? b.y - a.y : b.x - a.x) * 0.18;
      if (score < bestScore) { best = el; bestScore = score; }
    }
    if (best) { this.focus(best, { soft, pan: flat ? sign * 0.22 : 0 }); return true; }
    return false;
  }

  on(action, ev = {}) {
    if (['up', 'down', 'left', 'right'].includes(action)) {
      if ((action === 'left' || action === 'right') && this.cur?._adj) { this.cur._adj(action === 'right' ? 1 : -1); return true; }
      if (!this.move(action, ev.repeat) && !this.edge?.(action) && !ev.repeat) { play('edge'); ring.bump(action); }
      return true;
    }
    if (action === 'confirm') { if (this.cur?._act) { press(this.cur); this.cur._act(this.cur); } return true; }
    if (action === 'scroll') { const box = this.cur?.closest('.scroll') || this.root.querySelector('.scroll'); if (box) scrollBy(box, ev.amount); return true; }
    return false;
  }
}

/* --------------------------------------------------------------- Layers -- */

const layers = [];
export const top = () => layers.at(-1);
const host = () => document.getElementById('layers');

/** Points the highlight at whatever is selected on the top layer. */
export function aim() {
  const l = top();
  ring.to(l?.aim ? l.aim() : l?.area?.cur, l);
}

/** A layer is { el, on(action, ev), area?, aim?(), hints?(), closed?(), solid?, refresh?() }. */
export function push(layer) {
  layers.push(layer);
  host().append(layer.el);
  layer.el.classList.add('layer');
  requestAnimationFrame(() => requestAnimationFrame(() => layer.el.classList.add('in')));
  hints();
  return layer;
}
export function pop(layer = top()) {
  const i = layers.indexOf(layer);
  if (i < 0) return;
  layers.splice(i, 1);
  layer.el.classList.remove('in');
  layer.el.classList.add('out');
  setTimeout(() => layer.el.remove(), 240);
  layer.closed?.();
  hints();
}
export const closeAll = () => { while (layers.length > 1) pop(); };

let screen = null;
const DEPTH = ['boot', 'users', 'home']; // everything else is one step further in
const depth = (s) => { const i = DEPTH.findIndex((n) => app.screens[n] === s); return i < 0 ? DEPTH.length : i; };
/** Swaps the full-screen page at the bottom of the stack: further in zooms forward, back zooms out. */
export function go(name, ...args) {
  closeAll();
  const next = app.screens[name];
  if (screen === next) { next.enter?.(...args); hints(); return; }
  const old = screen;
  screen = next;
  layers[0] = next;
  const back = !!old && depth(next) < depth(old);
  next.el.classList.toggle('far', back);
  next.el.classList.remove('gone');
  if (!next.el.isConnected) document.getElementById('screens').append(next.el);
  if (old) { old.el.classList.toggle('far', !back); old.el.classList.remove('in'); old.leave?.(); setTimeout(() => { if (screen !== old) old.el.classList.add('gone'); }, 440); }
  next.enter?.(...args);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (screen === next) next.el.classList.add('in'); }));
  hints();
}
export const currentScreen = () => screen;

export function dispatch(action, ev) {
  const l = top();
  if (!l) return;
  l.on(action, ev);
  if (action !== 'scroll') hints();
}

export function hints() {
  aim();
  const bar = document.getElementById('hints');
  const list = top()?.hints?.() || [];
  const sig = JSON.stringify([list, app.input?.style, app.input?.keyboard, app.input?.settings().glyphs, app.input?.settings().confirm]);
  if (bar._sig === sig) return;
  bar._sig = sig;
  bar.replaceChildren(...list.map(([b, label]) => h('span.hint', null, h('span.g', { html: [].concat(b).map((x) => glyph(x, app.input)).join('') }), label)));
  animate(bar, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 200 });
}

export function refresh() {
  screen?.refresh?.();
  layers.slice(1).forEach((l) => l.refresh?.());
  hints();
}

/* --------------------------------------------------------------- Toasts -- */

let shown = [];
export function toast(iconName, text) {
  const box = document.getElementById('toasts');
  if (shown.some((t) => t.text === text)) return;
  const el = h('div.toast', { role: 'status' }, icon(iconName), text);
  const t = { text, el };
  shown.push(t);
  if (shown.length > 3) drop(shown[0]);
  box.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  setTimeout(() => drop(t), 4200);
}
function drop(t) {
  shown = shown.filter((x) => x !== t);
  t.el.classList.remove('in');
  setTimeout(() => t.el.remove(), 300);
}

/* ---------------------------------------------------------------- Mouse -- */

let mouseAt = { x: -1, y: -1 };
export function mouse() {
  addEventListener('pointermove', (e) => {
    if (Math.abs(e.screenX - mouseAt.x) + Math.abs(e.screenY - mouseAt.y) < 3) return; // layout moved under a still cursor
    mouseAt = { x: e.screenX, y: e.screenY };
    const el = e.target.closest?.('[data-f]');
    const area = el && !el.dataset.f && el.closest('.layer, .screen')?._area;
    if (area && area.root === (top().area?.root || top().el)) area.focus(el, { quiet: true });
  });
  addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-f]');
    if (!el) { if (e.target === top().el && top().el.classList.contains('layer')) dispatch('back', {}); return; }
    if (top().click?.(el)) return;
    const area = el.closest('.layer, .screen')?._area;
    if (area) { area.focus(el, { quiet: true }); press(el); el._act?.(el); hints(); }
  });
  addEventListener('contextmenu', (e) => { e.preventDefault(); const el = e.target.closest?.('[data-f]'); if (el) { top().pick?.(el); dispatch('start', {}); } });
  addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > 4) top().wheel?.(Math.sign(e.deltaY)); }, { passive: true });
}
