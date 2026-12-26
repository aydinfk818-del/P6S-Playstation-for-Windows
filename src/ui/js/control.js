// The control center: a quick bar over any screen, opened with PS / Home or the left center button.
import { app, h, icon, Area, push, pop, top, go, call, tryCall, me, face, gameById, time, tileArt } from './core.js';
import { powerMenu } from './dialogs.js';
import { playGame } from './actions.js';
import { play } from './sound.js';

let open = null;
export const toggleControl = () => { if (open) { play('back'); pop(open); } else show(); };

function show() {
  const card = h('div.cc-card');
  const clock = h('span.clock', null, time());
  const s = () => app.state.settings;
  const mini = (ic, label, act, on) => h(`button.mini${on ? '.on' : ''}`, { act }, icon(ic), h('span', null, label));
  const keyBtn = (ic, label, k) => mini(ic, label, () => { play('move'); call('key', k); });
  const flag = (ic, label, key) => mini(ic, `${label}: ${s()[key] ? 'On' : 'Off'}`, async () => { play(s()[key] ? 'off' : 'on'); await tryCall('setting', key, !s()[key]); }, s()[key]);

  const panels = {
    Playing: () => {
      const live = Object.entries(app.state.running).map(([id, r]) => ({ g: gameById(id), r })).filter((x) => x.g);
      return [h('h3', null, 'Playing now'), live.length ? h('div.minis', null, live.map(({ g, r }) => h('button.mini.game-mini', { act: () => { pop(open); playGame(g.id); } }, tileArt(g), h('span', null, r.state === 'running' ? `Resume ${g.name}` : `Starting ${g.name}…`)))) : h('p', null, 'No game is running.')];
    },
    Sound: () => [h('h3', null, 'Sound'), h('div.minis', null, keyBtn('volumeDown', 'PC volume down', 'volumeDown'), keyBtn('volumeUp', 'PC volume up', 'volumeUp'), keyBtn('mute', 'Mute PC', 'mute'), flag('volume', 'Menu sounds', 'uiSounds'), flag('music', 'P6S music', 'music'))],
    Music: () => [h('h3', null, 'Music player'), h('p', null, 'Controls whatever is playing on this PC, such as Spotify.'), h('div.minis', null, keyBtn('previous', 'Previous', 'previous'), keyBtn('playPause', 'Play or pause', 'playPause'), keyBtn('next', 'Next', 'next'))],
    Controllers: () => [h('h3', null, 'Controllers'), app.input.list.length ? h('div.minis', null, app.input.list.map((c) => h('div.mini.still', null, icon('pad'), h('span', null, `${c.pad.index + 1}. ${c.name}`)))) : h('p', null, 'No controller is awake. Press any button on one.')]
  };
  const go2 = (n) => () => { play('select'); pop(open); go(n); };
  const item = (ic, label, act, panel) => h('button.cc-item', { act, 'data-panel': panel, 'data-label': label, 'aria-label': label }, typeof ic === 'string' ? icon(ic) : ic);
  const into = () => { const b = card.querySelector('[data-f]'); if (b) area.focus(b); else play('edge'); };
  const power = item('power', 'Power', () => { play('select'); powerMenu(power); });
  const items = [
    item('home', 'Home', go2('home')), item('play', 'Playing now', into, 'Playing'), item('volume', 'Sound', into, 'Sound'), item('music', 'Music player', into, 'Music'),
    item('pad', 'Controllers', into, 'Controllers'), item('settings', 'Settings', go2('settings')), item(face(me()), 'Switch user', go2('users')), power
  ];
  const label = h('span.cc-label');
  const bar = h('div.cc-bar', null, items);
  const el = h('div.scrim.clear.control', { role: 'dialog', 'aria-label': 'Control center' }, h('div.cc-shade'), !document.querySelector('.screen.in .clock') && h('div.corner', null, clock), card, label, bar);
  let name = null;
  const draw = () => { const inside = card.contains(area.cur) ? [...card.querySelectorAll('[data-f]')].indexOf(area.cur) : -1; card.replaceChildren(...(name ? panels[name]() : [])); card.classList.toggle('on', !!name); if (inside >= 0) { area.cur = null; area.focus(card.querySelectorAll('[data-f]')[inside] || items[0], { quiet: true }); } };
  const area = new Area(el, {
    onFocus: (f) => {
      if (!bar.contains(f)) return;
      name = f.dataset.panel || null;
      draw();
      label.textContent = f.dataset.label;
      const r = f.getBoundingClientRect();
      label.style.left = `${r.left + r.width / 2}px`;
      const w = card.offsetWidth;
      card.style.left = `${Math.min(Math.max(innerWidth * 0.04, r.left + r.width / 2 - w / 2), innerWidth * 0.96 - w)}px`;
    }
  });
  const back = () => { const src = items.find((i) => i.dataset.panel === name); if (card.contains(area.cur)) { area.focus(src, { quiet: true }); play('back'); } else { play('back'); pop(open); } };
  open = push({
    el, area, refresh: draw, hints: () => [['confirm', 'Select'], ['back', 'Back']], closed: () => { open = null; },
    on(a, ev) {
      if (a === 'back') back();
      else if (a === 'down' && card.contains(area.cur) && !area.move('down')) back();
      else if (a === 'up' && bar.contains(area.cur)) into();
      else if (a !== 'down' || !card.contains(area.cur)) area.on(a, ev);
    }
  });
  area.focus(Object.values(app.state.running).length ? items[1] : items[0], { quiet: true, instant: true });
  play('open');
}
export const controlOpen = () => open && top() === open;
