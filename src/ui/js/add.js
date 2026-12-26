// Adding games: from this PC, from a file, or from Steam's catalogue. Also finds pictures for a game.
import { h, icon, gameById, Area, push, pop, call, tryCall, toast, hints } from './core.js';
import { listPanel, row, pickFile, typeText } from './dialogs.js';
import { animate } from './motion.js';
import { play } from './sound.js';

/** The "Add a game" panel. It stays open so you can add several; `done(id)` gets the last one. */
export async function addGame(done) {
  let last = null; let links = null; let filter = '';
  const added = new Map(); // place in the list -> game id
  const panel = listPanel({ title: 'Add a game', note: 'Looking for programs on this PC…', extra: [['north', 'Find in list', () => find()]] });
  panel.closed = () => { if (last) done?.(last); };
  const finish = async (id, name) => {
    last = id;
    play('added');
    toast('check', `${name} added.`);
    for (let i = 0; i < 40 && !gameById(id); i++) await new Promise((r) => setTimeout(r, 25)); // it reaches the library a moment later
  };

  const browse = row({
    label: 'Browse for a file', sub: 'Choose a program or shortcut anywhere on this PC', iconName: 'folder',
    act: async () => {
      const file = await pickFile({ title: 'Choose a program', kind: 'program' });
      const pick = file && (await pickMatch({ title: 'Which game is this?', own: { label: 'Use its own icon' }, about: tryCall('inspect', file) }));
      const id = pick && (await tryCall('addGame', { file, name: pick.name, steamId: pick.id }));
      if (id) { await finish(id, pick.name); panel.close(); }
    }
  });
  const steam = row({
    label: 'Look up a Steam game', sub: 'Add any game on Steam, even before you install it', iconName: 'search',
    act: async () => {
      const name = await typeText({ title: 'Which game do you want?', max: 50, doneLabel: 'Search' });
      const pick = name && (await pickMatch({ title: 'Choose a game', name }));
      const id = pick && (await tryCall('addSteam', { steamId: pick.id, name: pick.name }));
      if (id) { await finish(id, pick.name); panel.close(); }
    }
  });

  const entry = (l) => {
    const el = row({ label: l.name, sub: l.place, img: l.icon, iconName: 'link', act: () => flip(l, el), quiet: true });
    if (added.has(l)) mark(el, l, true);
    return el;
  };
  const mark = (el, l, on) => {
    el.querySelector('small').textContent = on ? 'Added. Select again to undo' : l.place;
    el.querySelector('.tick')?.remove();
    if (on) { const t = icon('check', 'tick'); el.append(t); animate(t, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 360 }); }
  };
  const flip = async (l, el) => {
    if (l.busy) return;
    l.busy = true;
    if (added.has(l)) {
      const id = added.get(l);
      if (await tryCall('removeGame', id)) { play('off'); added.delete(l); if (last === id) last = [...added.values()].at(-1) || null; mark(el, l, false); }
    } else {
      const id = await tryCall('addGame', l.aumid ? { aumid: l.aumid, name: l.name } : { file: l.path, name: l.name });
      if (id) { added.set(l, id); mark(el, l, true); finish(id, l.name); }
    }
    l.busy = false;
  };

  const group = (title, list) => (list.length ? [h('h4', null, `${title} (${list.length})`), ...list.map(entry)] : []);
  const draw = () => {
    const q = filter.toLowerCase();
    const shown = (links || []).filter((l) => l.name.toLowerCase().includes(q));
    panel.title('Add a game', filter ? `Showing “${filter}”` : 'Choose as many as you like');
    panel.rows([...(filter ? [row({ label: 'Show everything', iconName: 'restart', act: () => { filter = ''; draw(); } })] : [browse, steam]),
      ...group('Games on this PC', shown.filter((l) => l.game)), ...group(shown.some((l) => l.game) ? 'Everything else' : 'On this PC', shown.filter((l) => !l.game)),
      links && !shown.length && h('p.empty', null, 'Nothing here matches that.')].filter(Boolean));
  };
  const find = async () => {
    if (!links) { play('edge'); return; }
    const t = await typeText({ title: 'Find in list', value: filter, max: 30, doneLabel: 'Find' });
    if (t) { filter = t; draw(); }
  };

  panel.rows([browse, steam]);
  links = (await tryCall('shortcuts')) || [];
  if (!panel.el.isConnected) return;
  const at = panel.area.cur === steam ? steam : browse; // the list grew underneath; stay where you were
  draw();
  panel.area.focus(at, { quiet: true, instant: true });
  if (panel.area.cur !== at) hints();
}

/**
 * Shows Steam games that match a name, as covers. `own` adds a first choice that keeps the game's own icon.
 * `about` is a promise of a file's { name, icon }; reading one can take a moment on a busy PC, so this opens first.
 * Resolves with { id, name } (id is null for `own`), or null when dismissed.
 */
export function pickMatch({ title, name = '', own, about }) {
  return new Promise((resolve) => {
    let query = name; let run = 0;
    const note = h('p');
    const list = h('div.match-row');
    const el = h('div.scrim.center.deep', { role: 'dialog', 'aria-label': title }, h('div.ask.match', null, h('h2', null, title), note, list));
    const area = new Area(el);
    const end = (v) => { pop(layer); resolve(v); };
    const card = (label, pic, act) => h('button.pick-game', { act }, h('span.pic', null, pic), h('b', null, label));
    const ownCard = () => own && card(own.label, h('span.art.library', null, own.img ? h('img.ico', { src: own.img, alt: '' }) : icon('file')), () => { play('select'); end({ id: null, name: query }); });
    const layer = push({
      el, area, hints: () => [['west', own ? 'Change name' : 'Search again'], ['confirm', 'Select'], ['back', 'Back']],
      async on(a, ev) {
        if (a === 'back') { play('back'); end(null); } else if (a === 'west') {
          if (!query) { play('edge'); return; }
          const n = await typeText({ title: own ? 'What is it called?' : 'Which game do you want?', value: query, max: 50, doneLabel: 'Search' });
          if (n) { query = n; search(); }
        } else area.on(a, ev);
      }
    });
    const busy = () => h('div.busy', null, h('i'), h('i'), h('i'));
    const search = async () => {
      const mine = ++run;
      note.textContent = `Looking for “${query}” on Steam…`;
      list.replaceChildren(...[ownCard(), busy()].filter(Boolean));
      area.cur = null;
      if (own) area.first();
      let hits = null;
      try { hits = await call('findOnline', query); } catch { /* offline */ }
      if (mine !== run || !el.isConnected) return;
      note.textContent = !hits ? 'Steam could not be reached. Check your internet connection.' : hits.length ? `Results for “${query}”` : `Nothing on Steam matches “${query}”.`;
      const cards = (hits || []).slice(0, own ? 4 : 5).map((g) => {
        const img = h('img', { src: g.cover, alt: '' });
        img.addEventListener('error', () => { if (g.image && img.src !== g.image) img.src = g.image; }, { once: true });
        return card(g.name, h('span.art', null, img), () => { play('select'); end({ id: g.id, name: g.name }); });
      });
      list.replaceChildren(...[ownCard(), ...cards].filter(Boolean));
      if (!list.children.length) list.append(h('p.empty', null, 'Try a shorter name.'));
      cards.forEach((c, i) => animate(c, [{ opacity: 0, transform: 'translate3d(3rem, 0, 0)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 45 }));
      area.cur = null;
      const best = cards.find((c, i) => same(hits[i].name, query)) || (own ? list.firstElementChild : cards[0]);
      if (best) area.focus(best, { quiet: true, instant: true }); else hints();
    };
    play('open');
    if (!about) { search(); return; }
    note.textContent = 'Reading the file…';
    list.replaceChildren(busy());
    about.then((info) => {
      if (!el.isConnected) return;
      if (!info) { end(null); return; }
      query = info.name;
      own.img = info.icon;
      search();
    });
  });
}
const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Swaps a game's pictures and description for the ones on a Steam page you choose. */
export async function findPictures(g) {
  const pick = await pickMatch({ title: 'Find pictures', name: g.name });
  if (pick && (await tryCall('matchGame', g.id, pick.id)) !== undefined) toast('picture', `Using pictures from ${pick.name}.`);
}
