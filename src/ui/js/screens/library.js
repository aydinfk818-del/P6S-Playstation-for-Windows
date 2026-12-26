import { app, h, go, Area, icon, isFav, isHidden, tileArt, SOURCE, time, tryCall, toast } from '../core.js';
import { addGame } from '../add.js';
import { playGame, gameMenu, favorite } from '../actions.js';
import { play } from '../sound.js';
import { animate } from '../motion.js';

const SORTS = [['recent', 'Recently played', (a, b) => Math.max(b.lastPlayed, b.added) - Math.max(a.lastPlayed, a.added) || a.name.localeCompare(b.name)], ['name', 'Name', (a, b) => a.name.localeCompare(b.name)], ['time', 'Most played', (a, b) => b.playtime - a.playtime || a.name.localeCompare(b.name)]];

export class Library {
  constructor() {
    this.clock = h('span.clock');
    this.filters = h('nav.filters');
    this.info = h('p.count');
    this.grid = h('div.grid.scroll');
    this.el = h('section.screen.library', null, h('header.bar', null, h('h1', null, 'Game Library'), h('span.gap'), this.clock), h('div.tools', null, this.filters, h('span.gap'), this.info, h('button.chip.add', { 'data-id': 'new', act: () => this.add() }, icon('plus'), 'Add a game')), h('div.grid-frame', null, this.grid));
    this.area = new Area(this.el);
    this.filter = 'all'; this.sort = 0;
  }
  enter() { app.backdrop.mode('home'); app.backdrop.cover(false); this.sig = null; this.area.cur = null; this.refresh(); this.area.first('.game'); }

  groups() {
    const g = app.state.games;
    const out = [['all', 'All games', g.filter((x) => !isHidden(x.id))]];
    const fav = g.filter((x) => isFav(x.id));
    if (fav.length) out.push(['fav', 'Favorites', fav]);
    for (const s of [...new Set(g.map((x) => x.source))].sort()) out.push([s, s === 'custom' ? 'Added by you' : SOURCE[s], g.filter((x) => x.source === s && !isHidden(x.id))]);
    const hid = g.filter((x) => isHidden(x.id));
    if (hid.length) out.push(['hidden', 'Hidden', hid]);
    return out.filter((x) => x[2].length || x[0] === 'all');
  }
  refresh() {
    this.clock.textContent = time();
    const groups = this.groups();
    if (!groups.some((g) => g[0] === this.filter)) this.filter = 'all';
    const games = [...groups.find((g) => g[0] === this.filter)[2]].sort(SORTS[this.sort][2]);
    const sig = JSON.stringify([groups.map((g) => [g[0], g[2].length]), this.filter, this.sort, games, games.map((g) => isFav(g.id)), app.state.running, app.state.scanning]);
    if (sig === this.sig) return;
    this.sig = sig;
    const keep = this.area.cur?.dataset.id;
    this.info.textContent = `${SORTS[this.sort][1]} · ${games.length} ${games.length === 1 ? 'game' : 'games'}${app.state.scanning ? ' · Updating…' : ''}`;
    this.filters.replaceChildren(...groups.map(([id, label]) => h(`button.chip${id === this.filter ? '.on' : ''}`, { 'data-id': `f:${id}`, act: () => this.show(id) }, label)));
    this.grid.replaceChildren(
      ...games.map((g) => h('button.game', { 'data-id': g.id, act: () => playGame(g.id) }, h('span.pic', null, tileArt(g), app.state.running[g.id]?.state === 'running' && h('i.live'), isFav(g.id) && icon('heartOn', 'fav')), h('b', null, g.name), h('small', null, g.wish ? 'Not installed' : SOURCE[g.source]))),
      h('button.game.new', { 'data-id': 'add', act: () => this.add() }, h('span.pic', null, h('span.art.library', null, icon('plus'))), h('b', null, 'Add a game'), h('small', null, 'From this PC or Steam')));
    this.area.cur = null;
    const el = keep && this.el.querySelector(`[data-id="${CSS.escape(keep)}"]`);
    if (el) this.area.focus(el, { quiet: true, instant: true }); else this.area.first('.game');
  }
  show(id) {
    const all = this.groups().map((x) => x[0]);
    const dir = Math.sign(all.indexOf(id) - all.indexOf(this.filter)) || 1;
    this.filter = id;
    play('tab', { pan: dir * 0.2 });
    this.refresh();
    animate(this.grid, [{ opacity: 0, transform: `translate3d(${dir * 4}rem, 0, 0)` }, { opacity: 1, transform: 'none' }], { duration: 420 });
  }
  /** Adds games, then moves to the last one added. */
  add() {
    play('select');
    addGame((id) => { this.filter = 'all'; this.sig = null; this.refresh(); const el = this.grid.querySelector(`[data-id="${CSS.escape(id)}"]`); if (el) this.area.focus(el, { quiet: true }); });
  }
  step(d) {
    const g = this.groups().map((x) => x[0]);
    const n = g.indexOf(this.filter) + d;
    if (!g[n]) { play('edge'); return; }
    this.area.cur = null;
    this.show(g[n]);
    this.area.first('.game');
  }
  current() { const id = this.area.cur?.dataset.id; return app.state.games.find((g) => g.id === id); }
  hints() {
    const g = this.current();
    return [[['l1', 'r1'], 'Filter'], ['west', 'Sort'], ...(g ? [['north', isFav(g.id) ? 'Unfavorite' : 'Favorite'], ['start', 'Options']] : []), ['confirm', g ? (g.wish ? 'Get' : 'Play') : 'Select'], ['back', 'Back']];
  }
  on(a, ev) {
    const g = this.current();
    if (a === 'back') { play('back'); go('home'); } else if (a === 'l1') this.step(-1); else if (a === 'r1') this.step(1);
    else if (a === 'west') { this.sort = (this.sort + 1) % SORTS.length; play('tab'); this.refresh(); } else if (a === 'north') { if (g) favorite(g.id); } else if (a === 'start') { if (g) gameMenu(g.id, this.area.cur.querySelector('.pic')); } else this.area.on(a, ev);
  }
}
export async function rescan() { await tryCall('scan'); toast('library', 'Looking for new games…'); }
