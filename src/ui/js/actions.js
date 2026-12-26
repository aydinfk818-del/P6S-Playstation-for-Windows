// What you can do to a game: play, resume, close, favourite, change its pictures.
import { app, h, call, tryCall, toast, push, pop, top, gameById, isFav, isHidden, duration, refresh, icon } from './core.js';
import { ask, menu, typeText, pickFile } from './dialogs.js';
import { findPictures } from './add.js';
import { scrollBy } from './motion.js';
import { play as sound, music } from './sound.js';

let launching = null; // { id, layer, timer }

export async function playGame(id) {
  const g = gameById(id);
  if (!g) return;
  if (app.state.running[id]?.state === 'running') {
    sound('select');
    if (!(await tryCall('resume', id))) toast('info', `${g.name} is running, but its window could not be brought forward.`);
    return;
  }
  if (launching) return;
  if (g.wish) { sound('select'); if ((await tryCall('launch', id)) !== undefined) toast('bag', `Opening ${g.name} in Steam…`); return; }
  sound('launch');
  app.input.rumble('launch');
  showLaunch(g);
  music(false);
  const how = await tryCall('launch', id);
  if (how === undefined) hideLaunch();
  else if (how === 'untracked') setTimeout(hideLaunch, 5000); // nothing to watch for, so just get out of the way
}

function showLaunch(g) {
  const el = h('div.launching', { role: 'status' },
    g.hero && h('img.launch-bg', { src: g.hero, alt: '' }), h('div.launch-shade'),
    h('div.launch-mid', null, g.logo ? h('img.launch-logo', { src: g.logo, alt: g.name }) : h('h1', null, g.name), h('div.dots', null, h('i'), h('i'), h('i')), h('p', null, 'Starting…')));
  const layer = push({
    el, solid: true, hints: () => [['back', 'Keep waiting in the background']],
    on(a) { if (a === 'back') { sound('back'); hideLaunch(); } }
  });
  launching = { id: g.id, layer };
}
export function hideLaunch() {
  if (!launching) return;
  pop(launching.layer);
  launching = null;
  music(document.hasFocus());
}

export function onGameEvent(type, d) {
  const g = gameById(d.id);
  if (type === 'started' && launching?.id === d.id) setTimeout(hideLaunch, 1600);
  if (type === 'ended') {
    if (launching?.id === d.id) hideLaunch();
    toast('clock', `${g?.name || 'Game'}: played for ${d.seconds < 60 ? 'under a minute' : duration(d.seconds)}.`);
  }
  if (type === 'timeout') {
    if (launching?.id === d.id) hideLaunch();
    toast('info', `${g?.name || 'The game'} has not opened. Its store may need you to sign in or update.`);
  }
}

export async function closeGame(id) {
  const g = gameById(id);
  if (!(await ask({ title: `Close ${g.name}?`, text: 'Anything you have not saved in the game will be lost.', buttons: [{ label: 'Close game', value: true }, { label: 'Cancel', value: false }], focus: 1 }))) return;
  if (!(await tryCall('closeGame', id))) toast('info', `${g.name} has no window to close.`);
}

export async function favorite(id) {
  const on = !isFav(id);
  sound(on ? 'toast' : 'back');
  await tryCall('mark', 'favorites', id, on);
  toast(on ? 'heartOn' : 'heart', on ? 'Added to favorites.' : 'Removed from favorites.');
}

export function gameMenu(id, anchor) {
  const g = gameById(id);
  if (!g) return;
  const run = app.state.running[id]?.state;
  menu([
    { label: g.wish ? 'Get it on Steam' : run === 'running' ? 'Resume' : 'Play', icon: g.wish ? 'bag' : 'play', act: () => playGame(id) },
    run === 'running' && { label: 'Close game', icon: 'close', act: () => closeGame(id) },
    run === 'starting' && { label: 'Stop waiting for it', icon: 'close', act: () => call('cancelLaunch', id) },
    { label: isFav(id) ? 'Remove from favorites' : 'Add to favorites', icon: isFav(id) ? 'heartOn' : 'heart', act: () => favorite(id) },
    { label: 'Change name or pictures', icon: 'edit', act: () => customise(id, anchor) },
    g.args !== null && { label: 'Launch arguments', icon: 'code', act: () => launchArgs(id) },
    g.dir && { label: 'Open game folder', icon: 'folder', act: () => tryCall('openFolder', id) },
    g.steamId && !g.wish && { label: 'Manage in Steam', icon: 'link', act: () => tryCall('manage', id) },
    { label: isHidden(id) ? 'Show on home screen' : 'Hide from home screen', icon: isHidden(id) ? 'eye' : 'hide', act: () => tryCall('mark', 'hidden', id, !isHidden(id)) },
    g.added > 0 && { label: 'Remove from P6S', icon: 'trash', danger: true, act: () => removeGame(id) }
  ], anchor, g.name);
}

function customise(id, anchor) {
  const g = gameById(id);
  const picture = async (kind, title) => { const f = await pickFile({ title, kind: 'image' }); if (f && (await tryCall('setPicture', id, kind, f)) !== undefined) toast('picture', 'Picture changed.'); };
  menu([
    { label: 'Rename', icon: 'edit', act: async () => { const n = await typeText({ title: 'Rename this game', value: g.name, max: 60 }); if (n) tryCall('renameGame', id, n); } },
    { label: 'Find pictures on Steam', icon: 'search', act: () => findPictures(gameById(id)) },
    { label: 'Change tile picture', icon: 'picture', act: () => picture('tile', 'Choose a tile picture') },
    { label: 'Change title logo', icon: 'logo', act: () => picture('logo', 'Choose a title logo') },
    g.hasLogo && { label: g.textTitle ? 'Show title logo' : 'Show title as text', icon: g.textTitle ? 'eye' : 'text', act: () => tryCall('textTitle', id, !g.textTitle) },
    { label: 'Change background', icon: 'screen', act: () => picture('hero', 'Choose a background') },
    { label: 'Reset pictures', icon: 'restart', act: () => tryCall('resetPictures', id) }
  ], anchor, g.name);
}

/** What an added game is started with, such as --play. */
async function launchArgs(id) {
  const g = gameById(id);
  const t = await typeText({ title: `Launch arguments for ${g.name}`, note: 'Added when the game starts, for example --play. Leave it empty for none.', value: g.args, max: 300, code: true, doneLabel: 'Save' });
  if (t === null || t === g.args) return;
  if (await tryCall('setArgs', id, t)) toast('check', t ? 'Launch arguments saved.' : 'Launch arguments removed.');
}

async function removeGame(id) {
  const g = gameById(id);
  if (await ask({ title: `Remove ${g.name}?`, text: g.wish ? 'This takes it off your P6S library.' : 'This takes it off your P6S library. The game itself stays on your PC.', buttons: [{ label: 'Remove', value: true }, { label: 'Cancel', value: false }], focus: 1 })) {
    await tryCall('removeGame', id);
    toast('trash', `${g.name} removed.`);
  }
}

/** Reads one news post. */
export function readNews(item) {
  const body = h('div.news-body.scroll', { 'data-f': '' }, h('h1', null, item.title), h('p.date', null, new Date(item.date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })),
    item.blocks.map((b) => (b.type === 'img' ? h('img', { src: b.src, alt: '', loading: 'lazy' }) : h(b.type === 'h' ? 'h3' : b.type === 'li' ? 'p.li' : 'p', null, b.text))));
  const el = h('div.scrim.center', { role: 'dialog', 'aria-label': item.title }, h('div.news', null, body));
  const layer = push({
    el, hints: () => [['back', 'Back']],
    on(a, ev) {
      if (a === 'back') { sound('back'); pop(layer); return; }
      const by = { up: -0.35, down: 0.35, l1: -0.9, r1: 0.9 }[a];
      if (by) scrollBy(body, innerHeight * by);
      if (a === 'scroll') scrollBy(body, ev.amount);
    }
  });
  sound('open');
}
export { top, refresh, icon };
