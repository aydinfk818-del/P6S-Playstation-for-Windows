'use strict';
const { app, BrowserWindow, ipcMain, protocol, net, shell, nativeImage } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

const { Store } = require('./store');
const { Art, webpAlpha } = require('./art');
const { Player, splitArgs, joinArgs } = require('./play');
const native = require('./native');
const sources = require('./sources');

const UI = path.join(__dirname, '..', 'ui');
const flag = (n) => app.commandLine.getSwitchValue(n);
const HIDDEN = app.commandLine.hasSwitch('p6s-hidden'); // used by the automated checks
if (flag('p6s-data')) app.setPath('userData', path.resolve(flag('p6s-data')));

protocol.registerSchemesAsPrivileged([{ scheme: 'p6s', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(boot);

let win, store, art, player;
let stores = [];
let media = [];
let scanning = false;
let lastScan = 0;

const $ = () => store.data;
/** Games you added step aside once the same game is found installed. */
const allGames = () => { const have = new Set($().library.map((g) => g.id)); return [...$().library, ...$().customGames.filter((g) => !have.has(g.id))]; };
const findGame = (id) => allGames().find((g) => g.id === id);

/* ---------------------------------------------------------------- State -- */

function describe(g) {
  const o = $().overrides[g.id] || {};
  const p = $().play[g.id] || {};
  const files = { ...g.resolved, ...o.art };
  const v = (k) => files[k] && `p6s://img/game/${encodeURIComponent(g.id)}/${k}?v=${crypto.createHash('md5').update(files[k]).digest('hex').slice(0, 8)}`;
  return {
    id: g.id, name: o.name || g.name, source: g.source, dir: g.dir || null, size: g.size || 0,
    added: g.added || 0, wish: !!g.wish, args: argsOf(g), fit: !!(o.art?.tile && o.fit), textTitle: !!o.textTitle, steamId: g.steamId || null, news: !!(g.steamId || o.artId),
    playtime: Math.max(g.playtime || 0, p.seconds || 0), lastPlayed: Math.max(g.lastPlayed || 0, p.last || 0),
    lastSession: p.lastSession || 0, sessions: p.sessions || 0,
    tile: v('tile'), cover: v('cover'), hero: v('hero'), logo: o.textTitle ? undefined : v('logo'), hasLogo: !!files.logo, icon: v('icon'),
    description: files.description, developer: files.developer, released: files.released, genres: files.genres
  };
}

/** The launch arguments of a game you added, as text; null when it cannot take any. */
function argsOf(g) {
  if (g.source !== 'custom') return null;
  if (g.launch.type === 'exe') return joinArgs(g.launch.args);
  return g.shortcut ? g.shortcut.args : null;
}

function snapshot() {
  const d = $();
  return {
    version: app.getVersion(), user: os.userInfo().username, scanning, native: native.available(),
    settings: d.settings, padMaps: d.padMaps, activeProfile: d.activeProfile,
    profiles: d.profiles.map((p) => ({ ...p, picture: p.picture ? `p6s://img/avatar/${p.id}?v=${path.basename(p.picture)}` : null })),
    games: allGames().map(describe),
    stores: stores.map(({ id, name, blurb }) => ({ id, name, blurb })),
    media: media.concat(d.customMedia).map((m) => ({
      id: m.id, name: m.name, color: m.color, custom: !!m.custom, web: m.launch.type === 'web',
      icon: m.resolved?.icon ? `p6s://img/media/${m.id}/icon` : null, iconFull: !!m.resolved?.iconFull
    })),
    running: player.snapshot()
  };
}

let pushTimer = null;
let lastPush = '';
/** Tells the screen about changes: grouped together, and only when something is really different. */
function push() {
  pushTimer ||= setTimeout(() => {
    pushTimer = null;
    const now = snapshot();
    const text = JSON.stringify(now);
    if (text !== lastPush) { lastPush = text; send('state', now); }
  }, scanning ? 150 : 25);
}
const send = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send('p6s', type, data); };
const changed = () => { store.save(); push(); };

/* -------------------------------------------------------------- Library -- */

async function scan() {
  if (scanning) return;
  scanning = true;
  lastScan = Date.now();
  push();
  try {
    const { games, registry, browser } = await sources.scanAll();
    if (registry) $().browser = browser;
    // Without the registry most sources come back empty; keep what we knew.
    if (registry || !$().library.length) {
      const before = new Map($().library.map((g) => [g.id, g]));
      $().library = games.map((g) => ({ ...g, resolved: $().overrides[g.id]?.artId ? { ...prune(g.art), ...before.get(g.id)?.resolved } : { ...before.get(g.id)?.resolved, ...prune(g.art) } }));
    }
    stores = sources.findStores();
    const known = new Map(media.map((m) => [m.id, m.resolved]));
    media = sources.findMedia().map((m) => ({ ...m, resolved: known.get(m.id) }));
    changed();
    await resolveArt();
  } finally {
    scanning = false;
    changed();
  }
}

const prune = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v));

async function resolveArt(only) {
  const queue = only ? [only] : [...allGames(), ...media.map((m) => ({ ...m, source: 'media', id: `media:${m.id}`, target: m }))];
  const work = async () => {
    for (let g; (g = queue.shift());) {
      if (g.source === 'media' && !g.storeId) continue;
      const artId = $().overrides[g.id]?.artId;
      const r = await art.resolve(artId ? { ...g, artId } : g).catch(() => null);
      if (!r) continue;
      if (g.target) g.target.resolved = { ...r, iconFull: opaque(r.icon) };
      else { const live = findGame(g.id); if (live) live.resolved = r; }
      changed();
    }
  };
  await Promise.all([work(), work(), work(), work()]);
}

/** True when a picture has no see-through corner, so it can fill a whole tile. */
function opaque(file) {
  const img = file ? nativeImage.createFromPath(file) : null;
  if (!img || img.isEmpty()) return false;
  const { width, height } = img.getSize();
  const px = img.toBitmap();
  const alpha = (x, y) => px[(y * width + x) * 4 + 3];
  return [[1, 1], [width - 2, 1], [1, height - 2], [width - 2, height - 2]].every(([x, y]) => alpha(x, y) > 250);
}

/** Folders too broad to say "anything running from here is this game". */
function tooBroad(dir) {
  const d = path.normalize(dir).replace(/\\$/, '').toLowerCase();
  const e = process.env;
  const roots = [e.ProgramFiles, e['ProgramFiles(x86)'], e.SystemRoot, e.LOCALAPPDATA, e.APPDATA, os.homedir(), app.getPath('desktop'), app.getPath('downloads'), app.getPath('documents')];
  return /^[a-z]:$/.test(d) || roots.some((r) => r && r.toLowerCase() === d) || d.startsWith(`${(e.SystemRoot || 'C:\\Windows').toLowerCase()}\\`);
}

async function addGame({ file, name, aumid, steamId }) {
  if (aumid) return addApp(aumid, name);
  if (!sources.isFile(file)) throw new Error('That file could not be found.');
  const ext = path.extname(file).toLowerCase();
  if (!PICK.program.includes(ext)) throw new Error('P6S can add programs and shortcuts (.exe, .lnk, .url or .bat).');
  let target = file;
  let shortcut;
  if (ext === '.lnk') {
    try {
      const l = shell.readShortcutLink(file);
      target = l.target || file;
      if (/\.exe$/i.test(target)) shortcut = { target, args: l.args || '', cwd: l.cwd || path.dirname(target) };
    } catch { target = file; }
  }
  const real = ext !== '.url' && sources.isFile(target) && /\.(exe|bat|cmd)$/i.test(target);
  const dir = real ? path.dirname(target) : null;
  if ($().customGames.some((g) => g.file === file)) throw new Error('That game is already in your library.');
  const game = {
    id: `custom:${crypto.randomUUID()}`, name: (name || path.basename(file, path.extname(file))).trim().slice(0, 80), source: 'custom', file, dir,
    match: real ? (tooBroad(dir) ? { exes: [target.toLowerCase()] } : { dirs: [dir] }) : null,
    launch: ext === '.exe' ? { type: 'exe', target: file, args: [], cwd: path.dirname(file) } : { type: 'open', target: file },
    shortcut: real ? shortcut : undefined,
    lastPlayed: 0, playtime: 0, added: Date.now(), art: { icon: await iconFile(real ? target : file) }
  };
  return keep(game, steamId);
}

function keep(game, artId) {
  game.resolved = prune(game.art);
  if (artId) $().overrides[game.id] = { artId: String(artId) };
  $().customGames.push(game);
  changed();
  resolveArt(game);
  return game.id;
}

/** Adds a Microsoft Store app. Only ones Windows itself listed can be added. */
async function addApp(aumid, name) {
  const found = storeApps.get(aumid);
  if (!found) throw new Error('That app could not be found.');
  if ($().customGames.some((g) => g.launch.target === aumid)) throw new Error('That game is already in your library.');
  const img = sources.isFile(found.logo) ? nativeImage.createFromPath(found.logo) : null;
  return keep({
    id: `custom:${crypto.randomUUID()}`, name: String(name || found.name).trim().slice(0, 80), source: 'custom', dir: found.dir,
    match: { packages: [`${aumid.split('_')[0]}_`] }, launch: { type: 'aumid', target: aumid },
    lastPlayed: 0, playtime: 0, added: Date.now(), art: { icon: img && !img.isEmpty() ? saveIcon(aumid, img) : undefined }
  });
}
const storeApps = new Map(); // app id -> what the last look around found

/** Adds a game from Steam's catalogue that is not installed. It turns into the real one once it is. */
function addSteam({ steamId, name }) {
  if (!/^\d{1,10}$/.test(String(steamId))) throw new Error('That game could not be added.');
  const id = `steam:${steamId}`;
  if (findGame(id)) throw new Error('That game is already in your library.');
  return keep({
    id, name: String(name).trim().slice(0, 80), source: 'steam', steamId: String(steamId), wish: true, match: null,
    launch: { type: 'uri', target: `steam://store/${steamId}` }, lastPlayed: 0, playtime: 0, added: Date.now(), art: {}
  });
}

async function iconImage(file) {
  let img = null;
  try { img = await nativeImage.createThumbnailFromPath(file, { width: 256, height: 256 }); } catch { /* no large icon */ }
  if (!img || img.isEmpty()) img = await app.getFileIcon(file, { size: 'large' }).catch(() => null);
  return img && !img.isEmpty() ? img : null;
}
async function iconFile(file) {
  const img = await iconImage(file);
  if (!img) return undefined;
  return saveIcon(file, img);
}
function saveIcon(key, img) {
  const out = path.join(art.dir, 'icon-' + crypto.createHash('sha1').update(key).digest('hex') + '.png');
  fs.mkdirSync(art.dir, { recursive: true });
  fs.writeFileSync(out, img.toPNG());
  return out;
}

/** Copies a picture the user chose so it survives the original being moved. */
function keepPicture(file) {
  if (!sources.isFile(file) || !PICK.image.includes(path.extname(file).toLowerCase())) throw new Error('Choose a PNG, JPG, WebP, GIF or BMP picture.');
  const out = path.join(art.dir, `mine-${crypto.randomUUID()}${path.extname(file).toLowerCase()}`);
  fs.mkdirSync(art.dir, { recursive: true });
  fs.copyFileSync(file, out);
  return out;
}

/** Looks at a chosen picture: is it a cut-out logo? If so, empty space around it is trimmed away. */
function tidyLogo(file) {
  const img = nativeImage.createFromPath(file);
  if (img.isEmpty()) return webpAlpha(file); // WebP: only its header can be read here
  const { width, height } = img.getSize();
  const px = img.toBitmap();
  let clear = 0;
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0, i = 3; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      if (px[i] < 128) clear++;
      if (px[i] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    }
  }
  if (x1 < 0 || clear < width * height * 0.06) return false; // a full picture, perhaps with rounded corners
  if (x1 - x0 + 1 < width || y1 - y0 + 1 < height) fs.writeFileSync(file, img.crop({ x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).toPNG());
  return true;
}

const PICK = { program: ['.exe', '.lnk', '.url', '.bat', '.cmd'], image: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'] };

function listDir(dir, kind) {
  const allowed = PICK[kind] || [];
  if (!dir) {
    const places = [['Desktop', 'desktop'], ['Downloads', 'downloads'], ['Documents', 'documents'], ['Pictures', 'pictures']]
      .map(([name, key]) => ({ name, path: app.getPath(key), dir: true, place: true }));
    for (let c = 67; c <= 90; c++) {
      const root = `${String.fromCharCode(c)}:\\`;
      if (fs.existsSync(root)) places.push({ name: `Drive ${root.slice(0, 2)}`, path: root, dir: true, place: true });
    }
    return { path: null, parent: null, entries: places };
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => !/^[.$]/.test(e.name) && (e.isDirectory() || allowed.includes(path.extname(e.name).toLowerCase())))
    .map((e) => ({ name: e.name, path: path.join(dir, e.name), dir: e.isDirectory() }))
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const parent = path.dirname(dir);
  return { path: dir, parent: parent === dir ? null : parent, entries: entries.slice(0, 600) };
}

/* --------------------------------------------------------------- Window -- */

function hwnd() {
  return win.getNativeWindowHandle().readBigInt64LE(0);
}

function comeBack() {
  if (!win || win.isDestroyed() || HIDDEN) return;
  if (win.isMinimized()) win.restore();
  win.show();
  native.toFront(hwnd());
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 960, minHeight: 540, show: false, frame: false,
    fullscreen: $().settings.fullscreen && !HIDDEN, backgroundColor: '#05060a', title: 'P6S', icon: path.join(__dirname, '..', '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: false // keeps controllers readable while a game is in front, for "hold to return"
    }
  });
  win.removeMenu();
  win.once('ready-to-show', () => { if (!HIDDEN) win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('focus', () => { if (Date.now() - lastScan > 120000) scan(); }); // picks up games installed meanwhile
  win.on('closed', () => { win = null; app.quit(); });
  win.loadURL('p6s://app/index.html');
}

function serve(req) {
  const u = new URL(req.url);
  const gone = new Response(null, { status: 404 });
  let file;
  if (u.host === 'app') {
    file = path.normalize(path.join(UI, decodeURIComponent(u.pathname)));
    if (!file.startsWith(UI + path.sep)) return gone;
  } else if (u.host === 'img') {
    const [kind, id, part] = u.pathname.slice(1).split('/').map(decodeURIComponent);
    if (kind === 'game') file = $().overrides[id]?.art?.[part] || findGame(id)?.resolved?.[part];
    else if (kind === 'media') file = media.find((m) => m.id === id)?.resolved?.[part];
    else if (kind === 'avatar') file = $().profiles.find((p) => p.id === id)?.picture;
  }
  if (typeof file !== 'string' || !path.isAbsolute(file) || !sources.isFile(file)) return gone;
  return net.fetch(pathToFileURL(file).toString());
}

/** Opens a program with arguments through Windows, so it can ask for administrator approval. Resolves with a problem, or ''. */
function openWith(file, args, cwd) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath $env:P6S_FILE -ArgumentList $env:P6S_ARGS -WorkingDirectory $env:P6S_DIR -ErrorAction Stop'],
      { windowsHide: true, env: { ...process.env, P6S_FILE: file, P6S_ARGS: args, P6S_DIR: cwd } },
      (e) => resolve(e ? 'The game did not start. Windows may have blocked it, or the request was declined.' : ''));
  });
}

function browserExe() {
  const e = process.env;
  return [
    $().browser || '',
    path.join(e['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(e.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(e.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
  ].find(sources.isFile);
}

/* -------------------------------------------------------- Calls from UI -- */

const SETTING_VALUES = {
  theme: ['cobalt', 'graphite', 'ember', 'violet', 'teal'], glyphs: ['auto', 'ps', 'xbox', 'nintendo'],
  confirm: ['auto', 'south', 'east'], afterLaunch: ['minimize', 'stay']
};

const calls = {
  state: () => snapshot(),
  scan: () => { scan(); },

  setting(key, value) {
    const s = $().settings;
    if (!(key in s)) throw new Error('Unknown setting');
    if (SETTING_VALUES[key] ? !SETTING_VALUES[key].includes(value) : typeof value !== typeof s[key]) throw new Error('That value is not allowed');
    s[key] = key === 'volume' ? Math.min(1, Math.max(0, value)) : value;
    if (key === 'fullscreen' && !HIDDEN) win.setFullScreen(value);
    if (key === 'startWithWindows' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: value });
    if (key === 'onlineArt' && value) resolveArt();
    changed();
  },

  saveProfile({ id, name, avatar, picture }) {
    const list = $().profiles;
    let p = list.find((x) => x.id === id);
    if (!p) {
      if (list.length >= 8) throw new Error('P6S can hold up to 8 users.');
      p = { id: crypto.randomUUID(), favorites: [], hidden: [], created: Date.now() };
      list.push(p);
    }
    if (name !== undefined) p.name = String(name).trim().slice(0, 24) || 'Player';
    if (avatar !== undefined) { p.avatar = Number(avatar) || 0; p.picture = null; }
    if (picture) p.picture = keepPicture(picture);
    changed();
    return p.id;
  },
  deleteProfile(id) {
    $().profiles = $().profiles.filter((p) => p.id !== id);
    if ($().activeProfile === id) $().activeProfile = null;
    changed();
  },
  useProfile(id) {
    if (id !== null && !$().profiles.some((p) => p.id === id)) throw new Error('Unknown user');
    $().activeProfile = id;
    changed();
  },
  mark(list, gameId, on) {
    const p = $().profiles.find((x) => x.id === $().activeProfile);
    if (!p || !['favorites', 'hidden'].includes(list)) return;
    p[list] = p[list].filter((x) => x !== gameId);
    if (on) p[list].push(gameId);
    changed();
  },

  async launch(id) {
    const g = findGame(id);
    if (!g) throw new Error('That game is no longer installed.');
    if (g.wish) { await player.run(g.launch); return 'store'; }
    const p = ($().play[id] ||= { seconds: 0, sessions: 0, last: 0 });
    if (!g.match) {
      await player.run(g.launch);
      p.last = Date.now();
      changed();
      return 'untracked';
    }
    await player.launch(g);
    p.last = Date.now();
    changed();
    return 'tracked';
  },
  resume: (id) => player.focus(id),
  closeGame: (id) => player.close(id),
  cancelLaunch: (id) => player.forget(id),
  openStore: (id) => player.run(stores.find((s) => s.id === id).launch),
  openMedia: (id) => player.run(media.concat($().customMedia).find((m) => m.id === id).launch),
  openFolder: (id) => shell.openPath(findGame(id)?.dir || ''),
  manage(id) {
    const g = findGame(id);
    if (g?.steamId) return shell.openExternal(`steam://nav/games/details/${g.steamId}`);
  },
  news: (id) => { const from = $().overrides[id]?.artId || findGame(id)?.steamId; return from ? art.getNews(from) : []; },

  async shortcuts() {
    const owned = new Set(allGames().map((g) => g.name.toLowerCase()));
    const links = (await sources.findShortcuts()).filter((l) => !owned.has(l.name.toLowerCase()));
    return Promise.all(links.map(async (l) => {
      if (l.aumid) {
        storeApps.set(l.aumid, l);
        const logo = l.logo ? nativeImage.createFromPath(l.logo) : null;
        return { name: l.name, aumid: l.aumid, game: l.game, place: 'Microsoft Store', icon: logo && !logo.isEmpty() ? logo.resize({ height: 64 }).toDataURL() : null };
      }
      const icon = await app.getFileIcon(l.target && sources.isFile(l.target) ? l.target : l.path, { size: 'large' }).catch(() => null);
      return { name: l.name, path: l.path, game: l.game, place: l.desktop ? 'Desktop' : 'Start menu', icon: icon && !icon.isEmpty() ? icon.toDataURL() : null };
    }));
  },
  listDir: (dir, kind) => listDir(dir, kind),
  /** What to call a program you picked, and its icon. */
  async inspect(file) {
    if (!sources.isFile(file)) throw new Error('That file could not be found.');
    const [name, icon] = await Promise.all([sources.nameOf(file), iconImage(file)]);
    return { name, icon: icon ? icon.toDataURL() : null };
  },
  findOnline: (q) => art.search(String(q).slice(0, 80)),
  addGame: (o) => addGame(o),
  addSteam: (o) => addSteam(o),
  /** Uses the pictures and description of a Steam page for a game from anywhere. */
  async matchGame(id, steamId) {
    const g = findGame(id);
    if (!g || !/^\d{1,10}$/.test(String(steamId))) throw new Error('Those pictures could not be used.');
    const o = ($().overrides[id] ||= {});
    delete o.art;
    delete o.textTitle;
    o.artId = String(steamId);
    art.forget(id);
    await resolveArt(g);
    changed();
    return true;
  },
  removeGame(id) {
    $().customGames = $().customGames.filter((g) => g.id !== id);
    delete $().overrides[id];
    art.forget(id);
    changed();
    return true;
  },
  renameGame(id, name) {
    ($().overrides[id] ||= {}).name = String(name).trim().slice(0, 80) || undefined;
    changed();
  },
  setPicture(id, kind, file) {
    if (!['tile', 'hero', 'logo'].includes(kind) || !findGame(id)) throw new Error('That picture cannot be changed.');
    const o = ($().overrides[id] ||= {});
    const kept = keepPicture(file);
    if (kind !== 'hero') { const cutout = tidyLogo(kept); if (kind === 'tile') o.fit = cutout; else delete o.textTitle; }
    o.art = { ...o.art, [kind]: kept };
    changed();
    return true;
  },
  /** Shows the game's name in plain text in place of its title logo. */
  textTitle(id, on) {
    const o = ($().overrides[id] ||= {});
    if (on) o.textTitle = true; else delete o.textTitle;
    changed();
    return true;
  },
  /** Sets what an added game is started with, such as --play. */
  setArgs(id, text) {
    const g = $().customGames.find((x) => x.id === id);
    if (!g || argsOf(g) === null) throw new Error('That game cannot take launch arguments.');
    const args = splitArgs(String(text).replace(/[\x00-\x1f]/g, ' ').slice(0, 400));
    g.launch = g.launch.type === 'exe' ? { ...g.launch, args } : { type: 'exe', target: g.shortcut.target, args, cwd: g.shortcut.cwd };
    changed();
    return true;
  },
  resetPictures(id) {
    delete $().overrides[id]?.art;
    delete $().overrides[id]?.textTitle;
    delete $().overrides[id]?.artId;
    art.forget(id);
    changed();
    const g = findGame(id);
    if (g) resolveArt(g);
  },
  padMap(key, map) {
    if (map) $().padMaps[key] = map; else delete $().padMaps[key];
    changed();
  },

  key: (name) => native.mediaKey(name),
  comeBack: () => comeBack(),
  minimize: () => win.minimize(),
  system(what) {
    const run = (...a) => execFile('shutdown.exe', a, { windowsHide: true }, () => {});
    if (what === 'quit') app.quit();
    else if (what === 'sleep') native.sleepPc();
    else if (what === 'restart') { store.flush(); run('/r', '/t', '0'); }
    else if (what === 'shutdown') { store.flush(); run('/s', '/t', '0'); }
  }
};

/* ----------------------------------------------------------------- Boot -- */

function boot() {
  const data = app.getPath('userData');
  store = new Store(path.join(data, 'p6s.json'));
  art = new Art(path.join(data, 'art'), () => $().settings.onlineArt);
  player = new Player(native, {
    games: () => allGames().filter((g) => g.match),
    openExternal: (u) => shell.openExternal(u), openPath: (f) => shell.openPath(f), openWith,
    findRoblox: () => sources.findRoblox(process.env), browser: browserExe
  });
  stores = sources.findStores();
  media = sources.findMedia();

  player.on('change', push);
  player.on('started', (g, s) => {
    send('started', { id: g.id, ours: s.ours });
    if (s.ours && $().settings.afterLaunch === 'minimize' && !HIDDEN) setTimeout(() => win?.minimize(), 900);
  });
  player.on('ended', (g, s) => {
    const p = ($().play[g.id] ||= { seconds: 0, sessions: 0, last: 0 });
    p.seconds = Math.max(p.seconds, g.playtime || 0) + s.seconds;
    p.sessions += 1;
    p.lastSession = s.seconds;
    p.last = Date.now();
    changed();
    send('ended', { id: g.id, seconds: s.seconds });
    if (s.ours && $().settings.returnOnExit) comeBack();
  });
  player.on('timeout', (g) => send('timeout', { id: g.id }));

  protocol.handle('p6s', serve);
  ipcMain.handle('p6s', async (e, name, ...args) => {
    if (new URL(e.senderFrame.url).host !== 'app' || !Object.hasOwn(calls, name)) throw new Error('Not allowed');
    try { return { ok: await calls[name](...args) }; } catch (err) { return { error: err.message || 'Something went wrong.' }; }
  });

  createWindow();
  player.start();
  scan();
}

app.on('second-instance', comeBack);
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { player?.stop(); store?.flush(); });
