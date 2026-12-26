// Pop-ups shared by every screen: messages, menus, the keyboard, lists and file browsing.
import { app, h, icon, Area, push, pop, call, toast, face, hints } from './core.js';
import { avatar, avatarCount } from './art.js';
import { play } from './sound.js';
import { animate } from './motion.js';

/** Asks a question. Resolves with the chosen button's value, or null when dismissed. */
export function ask({ title, text, buttons = [{ label: 'OK', value: true }], focus = 0 }) {
  return new Promise((resolve) => {
    const done = (v) => { pop(layer); resolve(v); };
    const row = h('div.ask-buttons', null, buttons.map((b) => h(`button.btn${b.danger ? '.danger' : ''}`, { act: () => { play('select'); done(b.value); } }, b.label)));
    const el = h('div.scrim.center', { role: 'dialog', 'aria-label': title }, h('div.ask', null, h('h2', null, title), text && h('p', null, text), row));
    const area = new Area(el);
    const layer = push({
      el, area, hints: () => [['confirm', 'Select'], ['back', 'Back']],
      on(a, ev) { if (a === 'back') { play('back'); done(null); } else area.on(a, ev); }
    });
    area.focus(row.children[focus], { quiet: true });
    play('open');
  });
}

/** items: [{ label, icon, act, danger, on, sep }] placed beside an element, or centred. */
export function menu(items, anchor, title) {
  const close = () => pop(layer);
  const list = h('div.menu', { role: 'menu' }, title && h('h3', null, title), items.filter(Boolean).map((i) =>
    h(`button.menu-item${i.danger ? '.danger' : ''}`, { act: () => { play('select'); close(); i.act(); } }, i.icon && icon(i.icon), h('span', null, i.label), i.on && icon('check', 'tick'))));
  const el = h('div.scrim.clear', null, list);
  const area = new Area(el);
  const layer = push({ el, area, hints: () => [['confirm', 'Select'], ['back', 'Back']], on(a, ev) { if (a === 'back' || a === 'start') { play('back'); close(); } else area.on(a, ev); } });
  const r = anchor?.getBoundingClientRect();
  const m = list.getBoundingClientRect();
  const pad = innerHeight * 0.03;
  const x = r ? Math.min(r.right + pad * 0.6, innerWidth - m.width - pad) : (innerWidth - m.width) / 2;
  const y = r ? Math.min(Math.max(pad, r.top + r.height / 2 - m.height / 2), innerHeight - m.height - pad * 2) : (innerHeight - m.height) / 2;
  list.style.left = `${x}px`;
  list.style.top = `${y}px`;
  area.first();
  play('open');
}

/* ------------------------------------------------------------- Keyboard -- */

const ROWS = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,.-'];
const SYMBOLS = '_="/\\:+@%&';

/** The key grid itself; used by typeText() and by search. `code` adds symbols and leaves out automatic capitals. */
export function keyboard({ value = '', max = 40, done, change, doneLabel = 'Done', code }) {
  const kb = { value, upper: !value && !code };
  const put = (c) => { if (kb.value.length < max) { kb.value += c; play('type'); if (kb.upper) shift(false); change(kb.value); } else play('edge'); };
  const erase = () => { if (!kb.value) { play('edge'); return; } kb.value = kb.value.slice(0, -1); play('type'); if (!kb.value && !code) shift(true); change(kb.value); };
  const shift = (on) => { kb.upper = on; kb.el.classList.toggle('upper', on); };
  const finish = () => done(kb.value);
  kb.el = h('div.keyboard', null,
    (code ? [...ROWS, SYMBOLS] : ROWS).map((r) => h('div.keys', null, [...r].map((c) => h('button.key', { act: () => put(kb.upper ? c.toUpperCase() : c) }, h('span', null, c))))),
    h('div.keys.last', null,
      h('button.key.w2', { act: () => { shift(!kb.upper); play('type'); }, 'aria-label': 'Shift' }, icon('shift')),
      h('button.key.w5', { act: () => put(' '), 'aria-label': 'Space' }, h('span.space')),
      h('button.key.w2', { act: erase, 'aria-label': 'Delete' }, icon('backspace')),
      h('button.key.w2.go', { act: finish }, doneLabel)));
  shift(kb.upper);
  kb.hints = [['west', 'Delete'], ['north', 'Space'], ['start', doneLabel]];
  kb.on = (a) => {
    if (a === 'west') erase(); else if (a === 'north') put(' '); else if (a === 'start') finish(); else if (a === 'l2' || a === 'l3') shift(!kb.upper); else return false;
    return true;
  };
  /** Lets a real keyboard type straight into the field. */
  kb.type = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    if (e.key === 'Backspace') { erase(); return true; }
    if (e.key === 'Enter') { finish(); return true; }
    if (e.key.length === 1) { kb.upper = false; kb.el.classList.remove('upper'); put(e.key); return true; }
    return false;
  };
  return kb;
}

/** Asks for a line of text. Resolves with the text, or null when dismissed. `code` is for commands: symbols, and it may be left empty. */
export function typeText({ title, note, value = '', max = 24, doneLabel, code }) {
  return new Promise((resolve) => {
    const field = h(code ? 'div.field.code' : 'div.field');
    const show = (v) => field.replaceChildren(v, h('span.caret'));
    const end = (v) => { app.input.onType = null; pop(layer); resolve(v); };
    const kb = keyboard({ value, max, doneLabel, code, change: show, done: (v) => { if (v.trim() || code) { play('select'); end(v.trim()); } else play('edge'); } });
    const el = h('div.scrim.center.deep', { role: 'dialog', 'aria-label': title }, h('div.typing', null, h('h2', null, title), note && h('p.note', null, note), field, kb.el));
    const area = new Area(el);
    const layer = push({
      el, area, hints: () => [['confirm', 'Select'], ...kb.hints, ['back', 'Cancel']],
      on(a, ev) { if (a === 'back') { play('back'); end(null); } else if (!kb.on(a)) area.on(a, ev); }
    });
    app.input.onType = kb.type;
    show(value);
    area.first('.keys:nth-child(2) .key');
    play('open');
  });
}

/* ---------------------------------------------------------------- Lists -- */

/** A tall panel with a scrolling list. `fill(panel)` draws rows and may be called again. */
export function listPanel({ title, note, onBack, extra = [], wide }) {
  const head = h('header', null, h('h2', null, title), h('p.note', null, note || ''));
  const list = h('div.rows.scroll');
  const el = h('div.scrim.side', { role: 'dialog', 'aria-label': title }, h(`div.panel${wide ? '.wide' : ''}`, null, head, list));
  const area = new Area(el);
  const api = {
    el, area, list,
    title: (t, n) => { head.children[0].textContent = t; head.children[1].textContent = n || ''; },
    rows: (rows) => { list.replaceChildren(...rows); area.cur = null; list.scrollTop = 0; area.first(); hints(); animate(list, [{ opacity: 0, transform: 'translate3d(2.4rem, 0, 0)' }, { opacity: 1, transform: 'none' }], { duration: 320 }); },
    close: () => pop(api),
    hints: () => [['confirm', 'Select'], ...extra.map((x) => [x[0], x[1]]), ['back', 'Back']],
    on(a, ev) {
      if (a === 'back') { play('back'); if (!onBack || !onBack()) pop(api); return; }
      const x = extra.find((e) => e[0] === a);
      if (x) x[2](); else area.on(a, ev);
    }
  };
  push(api);
  play('open');
  return api;
}
export const row = ({ label, sub, iconName, img, act, on, quiet }) => h('button.row', { act: () => { if (!quiet) play('select'); act(); } },
  img ? h('img.row-img', { src: img, alt: '' }) : icon(iconName || 'file'), h('span.row-text', null, h('b', null, label), sub && h('small', null, sub)), on && icon('check', 'tick'));

/** Browses the PC for a program or a picture. Resolves with a path, or null. */
export function pickFile({ title, kind }) {
  return new Promise((resolve) => {
    let here = null;
    let settled = false;
    const finish = (v) => { settled = true; panel.close(); resolve(v); };
    const show = async (dir) => {
      let d;
      try { d = await call('listDir', dir, kind); } catch { play('error'); toast('folder', 'That folder cannot be opened.'); return; }
      here = d;
      panel.title(title, d.path || 'Choose where to look');
      const rows = d.entries.map((e) => row({ label: e.name, iconName: e.dir ? (e.place && /^Drive/.test(e.name) ? 'drive' : 'folder') : kind === 'image' ? 'picture' : 'file', act: () => (e.dir ? show(e.path) : finish(e.path)) }));
      if (d.path) rows.unshift(row({ label: 'Go up', iconName: 'up', act: () => show(d.parent) }));
      if (rows.length < 2 && d.path) rows.push(h('p.empty', null, kind === 'image' ? 'No pictures in this folder.' : 'No programs in this folder.'));
      panel.rows(rows);
    };
    const panel = listPanel({ title, onBack: () => { if (here?.path) { show(here.parent); return true; } return false; } });
    panel.closed = () => { if (!settled) resolve(null); };
    show(null);
  });
}

/* -------------------------------------------------- Things built on them -- */

/** Avatar chooser. Resolves with { avatar } or { picture }, or null. */
export function pickAvatar(current) {
  return new Promise((resolve) => {
    const end = (v) => { pop(layer); resolve(v); };
    const grid = h('div.avatars', null,
      Array.from({ length: avatarCount }, (_, i) => h('button.avatar-pick', { act: () => { play('select'); end({ avatar: i }); }, 'aria-label': `Avatar ${i + 1}` }, h('span.face', { html: avatar(i) }))),
      h('button.avatar-pick', { 'aria-label': 'Use a picture', act: async () => { const f = await pickFile({ title: 'Choose a picture', kind: 'image' }); if (f) end({ picture: f }); } }, h('span.face.blank', null, icon('picture'))));
    const el = h('div.scrim.center', { role: 'dialog', 'aria-label': 'Choose an avatar' }, h('div.ask.big', null, h('h2', null, 'Choose an avatar'), grid));
    const area = new Area(el);
    const layer = push({ el, area, hints: () => [['confirm', 'Select'], ['back', 'Back']], on(a, ev) { if (a === 'back') { play('back'); end(null); } else area.on(a, ev); } });
    area.focus(grid.children[current || 0], { quiet: true });
    play('open');
  });
}

export function powerMenu(anchor) {
  const sure = async (title, text, label, what) => { if (await ask({ title, text, buttons: [{ label, value: true }, { label: 'Cancel', value: false }], focus: 1 })) call('system', what); };
  menu([
    { label: 'Close P6S', icon: 'exit', act: () => call('system', 'quit') },
    { label: 'Go to Windows desktop', icon: 'minimize', act: () => call('minimize') },
    { label: 'Put PC to sleep', icon: 'moon', act: () => call('system', 'sleep') },
    { label: 'Restart PC', icon: 'restart', act: () => sure('Restart this PC?', 'Save anything open in other apps first.', 'Restart', 'restart') },
    { label: 'Turn off PC', icon: 'power', act: () => sure('Turn off this PC?', 'Save anything open in other apps first.', 'Turn off', 'shutdown') }
  ], anchor, 'Power');
}

export { face };
