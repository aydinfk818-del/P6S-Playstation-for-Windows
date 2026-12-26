// Controller test screen and the set-up wizard for pads with an unusual layout.
import { app, h, push, pop, tryCall, toast } from './core.js';
import { rawGlyph } from './art.js';
import { identify, readPad } from './input.js';
import { play } from './sound.js';

const SPOTS = { // positions on the drawing, in its own units
  up: [122, 118], down: [122, 170], left: [96, 144], right: [148, 144], north: [398, 112], south: [398, 176], west: [366, 144], east: [430, 144],
  select: [200, 92], start: [320, 92], guide: [260, 128], l3: [196, 206], r3: [324, 206], l1: [122, 46], r1: [398, 46], l2: [122, 16], r2: [398, 16]
};
const BODY = 'M150 66C110 60 74 74 62 112L30 250c-12 52 40 78 72 44l44-48h228l44 48c32 34 84 8 72-44L458 112c-12-38-48-52-88-46-18 3-26 12-44 12H194c-18 0-26-9-44-12Z';

function drawing(brand) {
  const el = h('div.pad-map', { html: `<svg viewBox="-10 -6 540 330"><path d="${BODY}" class="pad-body"/><circle cx="196" cy="206" r="31" class="well"/><circle cx="324" cy="206" r="31" class="well"/><circle cx="196" cy="206" r="22" class="stick" data-s="l"/><circle cx="324" cy="206" r="22" class="stick" data-s="r"/></svg>` });
  for (const [n, [x, y]] of Object.entries(SPOTS)) {
    if (n === 'l3' || n === 'r3') continue;
    const arrow = { up: '▲', down: '▼', left: '◀', right: '▶' }[n];
    el.append(h(`span.spot${arrow ? '.dir' : ''}`, { 'data-b': n, style: `left:${((x + 10) / 540) * 100}%;top:${((y + 6) / 330) * 100}%`, html: arrow || rawGlyph(n, brand) }));
  }
  return el;
}

function light(map, s, pad) {
  map.querySelectorAll('.spot').forEach((n) => n.classList.toggle('on', !!s[n.dataset.b]));
  for (const [k, i, b] of [['l', 0, 'l3'], ['r', 2, 'r3']]) {
    const c = map.querySelector(`[data-s=${k}]`);
    c.style.transform = `translate(${(pad.axes[i] || 0) * 13}px, ${(pad.axes[i + 1] || 0) * 13}px)`;
    c.classList.toggle('on', !!s[b]);
  }
}

export function testPad(index) {
  const pad = navigator.getGamepads()[index];
  if (!pad) return;
  const who = identify(pad.id);
  const map = drawing(who.brand);
  const el = h('div.scrim.center', { role: 'dialog', 'aria-label': 'Controller test' }, h('div.ask.big', null, h('h2', null, who.name), h('p', null, 'Press anything to see it light up. Hold any button for two seconds to finish.'), map));
  let since = 0; let armed = false;
  const end = () => { app.input.capture = null; pop(layer); play('back'); app.input.pads.forEach((p) => { p.wait = true; }); };
  const layer = push({ el, hints: () => [], on(a, ev) { if (ev.keyboard && (a === 'back' || a === 'confirm')) end(); } });
  play('open');
  app.input.capture = (p) => {
    if (p.index !== index) return;
    const s = readPad(p, app.state.padMaps[who.key]);
    light(map, s, p);
    const any = p.buttons.some((b) => b.pressed);
    if (!any) { armed = true; since = 0; return; }
    if (!armed) return;
    since ||= performance.now();
    if (performance.now() - since > 2000) end();
  };
}

const STEPS = [['south', 'the bottom button'], ['east', 'the right button'], ['west', 'the left button'], ['north', 'the top button'], ['up', 'up on the d-pad'], ['down', 'down on the d-pad'], ['left', 'left on the d-pad'], ['right', 'right on the d-pad'],
  ['l1', 'the left shoulder button'], ['r1', 'the right shoulder button'], ['l2', 'the left trigger'], ['r2', 'the right trigger'], ['select', 'the left center button'], ['start', 'the right center button']];

/** What changed on the pad compared with when nobody was touching it. */
export function findPress(pad, rest) {
  const b = pad.buttons.findIndex((x, i) => (x.pressed || x.value > 0.6) && !rest.buttons[i]);
  if (b >= 0) return { b };
  for (let a = 0; a < pad.axes.length; a++) {
    const v = pad.axes[a];
    if (Math.abs(rest.axes[a]) > 1.01) { if (Math.abs(v) <= 1.01) return { a, v }; } // a d-pad reported as a dial
    else if (Math.abs(v - rest.axes[a]) > 0.6) return { a, d: Math.sign(v - rest.axes[a]) };
  }
  return null;
}

export function mapPad(index) {
  const pad = navigator.getGamepads()[index];
  if (!pad) return;
  const who = identify(pad.id);
  const map = drawing(who.brand);
  const title = h('h2'); const note = h('p');
  const el = h('div.scrim.center', { role: 'dialog', 'aria-label': 'Set up buttons' }, h('div.ask.big', null, title, note, map));
  const result = {};
  let step = -1; let rest = null; let since = performance.now(); let phase = 'rest';
  const end = () => { app.input.capture = null; pop(layer); app.input.pads.forEach((p) => { p.wait = true; }); };
  const next = () => {
    step += 1; since = performance.now(); phase = 'release';
    if (step === STEPS.length) {
      end();
      play('toast');
      tryCall('padMap', who.key, result).then(() => toast('pad', `${who.name} is set up.`));
      return;
    }
    title.textContent = `Press ${STEPS[step][1]}`;
    note.textContent = `Step ${step + 1} of ${STEPS.length}. If your controller does not have it, wait and it will be skipped.`;
    map.querySelectorAll('.spot').forEach((n) => n.classList.toggle('on', n.dataset.b === STEPS[step][0]));
  };
  const layer = push({ el, hints: () => [], on(a, ev) { if (ev.keyboard && a === 'back') { play('back'); end(); } } });
  title.textContent = 'Let go of everything';
  note.textContent = 'Put the controller down for a moment so P6S can see it at rest.';
  play('open');
  app.input.capture = (p) => {
    if (p.index !== index) return;
    const now = performance.now();
    if (phase === 'rest') {
      if (p.buttons.some((b) => b.pressed)) since = now;
      if (now - since > 1200) { rest = { buttons: p.buttons.map((b) => b.pressed), axes: [...p.axes] }; next(); }
      return;
    }
    const hit = findPress(p, rest);
    if (phase === 'release') { if (!hit) phase = 'wait'; return; }
    if (hit) {
      if (Object.values(result).some((r) => JSON.stringify(r) === JSON.stringify(hit))) { note.textContent = 'You already used that one. Press a different button.'; return; }
      result[STEPS[step][0]] = hit;
      play('select');
      next();
    } else if (now - since > 8000) { play('edge'); next(); }
  };
}
