import { app, h, go, Area, icon, call, tryCall, toast, face, me } from '../core.js';
import { ask } from '../dialogs.js';
import { addGame } from '../add.js';
import { createUser, userMenu } from './users.js';
import { testPad, mapPad } from '../pads.js';
import { rawGlyph, logo } from '../art.js';
import { play } from '../sound.js';
import { rescan } from './library.js';

const s = () => app.state.settings;
const set = (k, v) => tryCall('setting', k, v);

const toggle = (label, sub, key) => ({ kind: 'toggle', label, sub, key });
const choice = (label, sub, key, options) => ({ kind: 'choice', label, sub, key, options });
const button = (label, sub, act, extra = {}) => ({ kind: 'button', label, sub, act, ...extra });

const PAGES = [
  ['Controllers', 'pad', () => [
    ...(app.input.list.length ? app.input.list.map((c) => ({ kind: 'pad', c })) : [{ kind: 'note', text: 'No controller yet. Plug one in or pair it with Bluetooth, then press any button on it.' }]),
    choice('Button icons', 'Automatic follows the controller in your hands', 'glyphs', [['auto', 'Automatic'], ['ps', 'PlayStation'], ['xbox', 'Xbox'], ['nintendo', 'Nintendo']]),
    choice('Select button', 'Automatic uses A on Nintendo and the bottom button elsewhere', 'confirm', [['auto', 'Automatic'], ['south', 'Bottom button'], ['east', 'Right button']]),
    toggle('Vibration', 'Light taps as you move around', 'vibration'),
    toggle('Hold to return from a game', 'Hold both center buttons for one second to come back to P6S', 'holdToReturn')
  ]],
  ['Sound', 'volume', () => [
    { kind: 'slider', label: 'P6S volume', sub: 'Menu sounds and music only', key: 'volume' },
    toggle('Menu sounds', null, 'uiSounds'),
    toggle('Background music', 'Stops when a game starts', 'music')
  ]],
  ['Screen', 'screen', () => [
    choice('Background color', 'Shown wherever there is no game artwork', 'theme', [['cobalt', 'Cobalt'], ['graphite', 'Graphite'], ['ember', 'Ember'], ['violet', 'Violet'], ['teal', 'Teal']]),
    toggle('Full screen', null, 'fullscreen'),
    toggle('Reduce motion', 'Holds the background still and shortens animations', 'reduceMotion'),
    toggle('24-hour clock', null, 'clock24')
  ]],
  ['Library', 'library', () => [
    button('Look for new games', app.state.scanning ? 'Looking now…' : `${app.state.games.length} games found on this PC`, () => { play('select'); rescan(); }),
    button('Add a game', 'Anything on this PC, or any game on Steam', () => { play('select'); addGame(); }),
    toggle('Find artwork and news online', 'Sends game names to Steam and the Microsoft Store', 'onlineArt')
  ]],
  ['Playing games', 'play', () => [
    choice('When a game opens', null, 'afterLaunch', [['minimize', 'Minimize P6S'], ['stay', 'Keep P6S open']]),
    toggle('Come back when a game closes', null, 'returnOnExit')
  ]],
  ['Users', 'user', () => [
    ...app.state.profiles.map((p) => button(p.name, p.id === me()?.id ? 'Signed in' : null, (el) => { play('select'); userMenu(p, el); }, { face: p })),
    button('Add a user', null, () => { play('select'); createUser(); }, { ic: 'plus' }),
    toggle('Skip the user screen', 'Goes straight to the last user', 'openLastUser')
  ]],
  ['System', 'settings', () => [
    toggle('Start P6S with Windows', null, 'startWithWindows'),
    { kind: 'about' }
  ]]
];

export class Settings {
  constructor() {
    this.nav = h('nav.set-nav');
    this.pane = h('div.set-pane.scroll');
    this.nav.append(...PAGES.map(([name, ic], i) => h('button.set-link', { 'data-i': i, act: () => { play('select'); this.enterPane(); } }, icon(ic), name)));
    this.el = h('section.screen.settings', null, h('header.bar', null, h('h1', null, 'Settings')), h('div.set-body', null, this.nav, this.pane));
    this.page = 0; this.last = {};
    this.area = new Area(this.el, {
      onFocus: (el) => { if (el.dataset.i !== undefined && Number(el.dataset.i) !== this.page) { this.page = Number(el.dataset.i); this.sig = null; this.refresh(); this.pane.scrollTop = 0; } },
      edge: (dir) => {
        if (dir === 'right' && this.inNav()) return this.enterPane();
        if (dir === 'left' && !this.inNav()) { this.area.focus(this.nav.children[this.page]); return true; }
        return false;
      }
    });
  }
  inNav() { return this.area.cur?.dataset.i !== undefined; }
  enterPane() { const f = this.pane.querySelector('[data-f]'); if (f) this.area.focus(f, { quiet: true }); return !!f; }
  enter() { app.backdrop.mode('home'); app.backdrop.cover(false); this.sig = null; this.refresh(); this.area.cur = null; this.area.focus(this.nav.children[this.page], { quiet: true, instant: true }); }

  refresh() {
    const sig = JSON.stringify([this.page, s(), app.state.profiles, app.state.activeProfile, app.state.scanning, app.state.games.length, app.input.list.map((p) => p.pad.index + p.key), app.state.padMaps, app.input.style]);
    if (sig === this.sig) return;
    this.sig = sig;
    [...this.nav.children].forEach((n, i) => n.classList.toggle('on', i === this.page));
    const at = this.inNav() ? -1 : [...this.pane.querySelectorAll('[data-f]')].indexOf(this.area.cur);
    this.pane.replaceChildren(h('h2', null, PAGES[this.page][0]), ...PAGES[this.page][2]().map((o) => this.draw(o)).flat());
    if (at >= 0) { this.area.cur = null; const f = this.pane.querySelectorAll('[data-f]'); this.area.focus(f[Math.min(at, f.length - 1)], { quiet: true, instant: true }); }
  }

  /** Rows are redrawn on every change, so start from the old value and let it slide to the new one. */
  slide(key, value, show) {
    const was = this.last[key] ?? value;
    this.last[key] = value;
    show(was);
    if (was !== value) requestAnimationFrame(() => requestAnimationFrame(() => show(value)));
  }

  draw(o) {
    const text = h('span.row-text', null, h('b', null, o.label), o.sub && h('small', null, o.sub));
    if (o.kind === 'toggle') {
      const on = s()[o.key];
      const flip = () => { play(on ? 'off' : 'on'); set(o.key, !on); };
      const knob = h('i.switch');
      this.slide(o.key, on, (v) => knob.classList.toggle('on', v));
      return h('button.opt', { act: flip, role: 'switch', 'aria-checked': String(on) }, text, knob);
    }
    if (o.kind === 'choice') {
      const i = o.options.findIndex((x) => x[0] === s()[o.key]);
      const step = (d) => { play('move'); set(o.key, o.options[(i + d + o.options.length) % o.options.length][0]); };
      return h('button.opt', { act: () => step(1), adj: step }, text, h('span.pick', null, h('i', null, '‹'), h('span', null, o.options[i]?.[1]), h('i', null, '›')));
    }
    if (o.kind === 'slider') {
      const v = Math.round(s()[o.key] * 20);
      const bar = h('i');
      this.slide(o.key, v, (n) => { bar.style.transform = `translateX(${n * 5 - 100}%)`; });
      return h('button.opt', { act: () => play('move'), adj: (d) => { const n = Math.min(20, Math.max(0, v + d)); if (n === v) play('edge'); else set(o.key, n / 20).then(() => play('move')); } }, text, h('span.slider', null, bar), h('span.pct', null, `${v * 5}%`));
    }
    if (o.kind === 'pad') {
      const { c } = o;
      const mapped = !!app.state.padMaps[c.key];
      return h('div.pad-card', null, h('div.pad-head', null, icon('pad'), text.replaceChildren(h('b', null, c.name), h('small', null, `Controller ${c.pad.index + 1} · ${mapped ? 'Your own button layout' : c.pad.mapping === 'standard' ? 'Ready to use' : 'Unusual layout, set it up below if buttons are mixed up'}`)) || text, h('span.pad-glyphs', { html: ['south', 'east', 'west', 'north'].map((b) => rawGlyph(b, c.brand)).join('') })),
        h('div.pad-acts', null, h('button.btn.small', { act: () => testPad(c.pad.index) }, 'Test buttons'), h('button.btn.small', { act: () => mapPad(c.pad.index) }, 'Set up buttons'),
          mapped && h('button.btn.small', { act: async () => { play('select'); await tryCall('padMap', c.key, null); toast('pad', 'Back to the standard layout.'); } }, 'Reset layout')));
    }
    if (o.kind === 'note') return h('p.note', null, o.text);
    if (o.kind === 'about') return h('div.about', null, h('span', { html: logo }), h('p', null, `Version ${app.state.version}`), !app.state.native && h('p.note', null, 'Play time and "come back when a game closes" are off, because Windows blocked a component P6S needs.'));
    return h('button.opt', { act: o.act }, o.face ? face(o.face) : o.ic && icon(o.ic), text);
  }

  hints() { return [['confirm', this.inNav() ? 'Open' : 'Change'], ['back', 'Back']]; }
  on(a, ev) {
    if (a === 'back') { play('back'); if (this.inNav()) go('home'); else this.area.focus(this.nav.children[this.page], { quiet: true }); } else this.area.on(a, ev);
  }
}
export { ask, call };
