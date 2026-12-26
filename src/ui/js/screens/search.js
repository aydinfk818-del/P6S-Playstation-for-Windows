import { app, h, go, Area, icon, tileArt, mediaArt, SOURCE, tryCall } from '../core.js';
import { keyboard } from '../dialogs.js';
import { playGame, gameMenu } from '../actions.js';
import { play } from '../sound.js';

export class Search {
  constructor() {
    this.field = h('div.field.search-field');
    this.results = h('div.results');
    this.keys = h('div.search-keys');
    this.el = h('section.screen.search', null, h('div.search-top', null, icon('search'), this.field), this.results, this.keys);
    this.area = new Area(this.el);
  }
  enter() {
    app.backdrop.mode('home'); app.backdrop.cover(false);
    this.kb = keyboard({ max: 40, doneLabel: 'Results', change: (v) => this.show(v), done: () => this.toResults() });
    this.kb.el.classList.remove('upper'); this.kb.upper = false;
    this.keys.replaceChildren(this.kb.el);
    app.input.onType = (e) => (e.key === ' ' && this.area.cur?.classList.contains('game') ? false : this.kb.type(e));
    this.show('');
    this.area.cur = null;
    this.area.first('.keys:nth-child(2) .key');
  }
  leave() { app.input.onType = null; }
  toResults() { const r = this.results.querySelector('[data-f]'); if (r) this.area.focus(r); else play('edge'); }
  show(v) {
    this.query = v;
    const q = v.trim().toLowerCase();
    this.field.replaceChildren(v ? h('span', null, v) : h('span.ghost', null, 'Search your games and apps'), h('span.caret'));
    const score = (n) => { const t = n.toLowerCase(); return t.startsWith(q) ? 0 : t.split(/\W+/).some((w) => w.startsWith(q)) ? 1 : t.includes(q) ? 2 : 9; };
    const games = app.state.games.map((g) => ({ s: q ? score(g.name) : 0, g })).filter((x) => x.s < 9);
    const media = q ? app.state.media.map((m) => ({ s: score(m.name) + 0.5, m })).filter((x) => x.s < 9) : [];
    const hits = [...games, ...media].sort((a, b) => a.s - b.s || (b.g?.lastPlayed || 0) - (a.g?.lastPlayed || 0)).slice(0, 7);
    this.results.replaceChildren(...(hits.length ? hits.map(({ g, m }) => h('button.game', { 'data-id': g?.id, act: () => (g ? playGame(g.id) : (play('launch'), tryCall('openMedia', m.id))) }, h('span.pic', null, g ? tileArt(g) : mediaArt(m)), h('b', null, (g || m).name), h('small', null, g ? (g.wish ? 'Not installed' : SOURCE[g.source]) : 'Media')))
      : [h('p.empty', null, `Nothing on this PC matches “${v}”.`)]));
  }
  refresh() {}
  hints() { return [['confirm', 'Select'], ...(this.area.cur?.dataset.id ? [['start', 'Options']] : this.kb?.hints || []), ['back', 'Back']]; }
  on(a, ev) {
    const id = this.area.cur?.dataset.id;
    if (a === 'back') { play('back'); go('home'); } else if (a === 'start' && id) gameMenu(id, this.area.cur.querySelector('.pic')); else if (!this.kb.on(a)) this.area.on(a, ev);
  }
}
