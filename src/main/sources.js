'use strict';
// Finds installed games. Each source returns plain objects:
//   { id, name, source, dir, match: { dirs, names? }, launch: { type, target, args? },
//     lastPlayed (ms), playtime (seconds), art: {...local files}, storeId?, steamId? }
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { parseVdf } = require('./vdf');

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const list = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const isDir = (d) => { try { return !!d && fs.statSync(d).isDirectory(); } catch { return false; } };
const isFile = (f) => { try { return !!f && fs.statSync(f).isFile(); } catch { return false; } };
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function runScan(mode, ...extra) {
  const script = path.join(__dirname, 'scan.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  return new Promise((resolve) => {
    execFile('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Mode', mode, ...extra],
      { windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: 30000, encoding: 'utf8' },
      (err, out) => {
        try { resolve(JSON.parse(out)); } catch { resolve(null); }
      });
  });
}

/* ---------------------------------------------------------------- Steam -- */

const STEAM_TOOLS = /^(Steamworks Common|Proton |Steam Linux Runtime|SteamVR$)/i;

function steamArt(steam, userIds, appId) {
  const art = {};
  for (const u of userIds) {
    const grid = path.join(steam, 'userdata', u, 'config', 'grid');
    for (const [kind, suffix] of [['cover', 'p'], ['hero', '_hero'], ['logo', '_logo']]) {
      for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
        const f = path.join(grid, `${appId}${suffix}.${ext}`);
        if (!art[kind] && isFile(f)) art[kind] = f;
      }
    }
  }
  const files = [];
  const base = path.join(steam, 'appcache', 'librarycache', String(appId));
  for (const e of list(base)) {
    if (e.isFile()) files.push(path.join(base, e.name));
    else for (const s of list(path.join(base, e.name))) if (s.isFile()) files.push(path.join(base, e.name, s.name));
  }
  // Older Steam clients keep one flat folder instead.
  for (const n of ['library_600x900.jpg', 'library_hero.jpg', 'logo.png', 'header.jpg']) {
    files.push(path.join(steam, 'appcache', 'librarycache', `${appId}_${n}`));
  }
  const pick = (re) => files.find((f) => re.test(f) && isFile(f));
  art.cover ||= pick(/library_(600x900(_2x)?|capsule(_2x)?)\.(jpg|png)$/i);
  art.hero ||= pick(/library_hero(_2x)?\.(jpg|png)$/i);
  art.logo ||= pick(/logo(_2x)?\.png$/i);
  art.header = pick(/header(_2x)?\.jpg$/i);
  return art;
}

function steamPlaytimes(steam, userIds) {
  const times = {};
  for (const u of userIds) {
    const t = read(path.join(steam, 'userdata', u, 'config', 'localconfig.vdf'));
    if (!t) continue;
    const root = parseVdf(t);
    const apps = root.userlocalconfigstore?.software?.valve?.steam?.apps || {};
    for (const [id, a] of Object.entries(apps)) {
      if (typeof a !== 'object') continue;
      const cur = times[id] || { playtime: 0, lastPlayed: 0 };
      cur.playtime = Math.max(cur.playtime, (Number(a.playtime) || 0) * 60);
      cur.lastPlayed = Math.max(cur.lastPlayed, (Number(a.lastplayed) || 0) * 1000);
      times[id] = cur;
    }
  }
  return times;
}

function scanSteam(steamPath) {
  const steam = steamPath && path.normalize(steamPath);
  if (!isDir(steam)) return [];
  const userIds = list(path.join(steam, 'userdata')).filter((e) => e.isDirectory() && e.name !== '0').map((e) => e.name);
  const times = steamPlaytimes(steam, userIds);
  const libs = new Set([steam]);
  const folders = parseVdf(read(path.join(steam, 'steamapps', 'libraryfolders.vdf')) || '').libraryfolders || {};
  for (const f of Object.values(folders)) if (f && f.path) libs.add(path.normalize(f.path));

  const games = [];
  const seen = new Set();
  for (const lib of libs) {
    const apps = path.join(lib, 'steamapps');
    for (const e of list(apps)) {
      const m = /^appmanifest_(\d+)\.acf$/i.exec(e.name);
      if (!m || seen.has(m[1])) continue;
      const s = parseVdf(read(path.join(apps, e.name)) || '').appstate;
      if (!s || !(Number(s.stateflags) & 4)) continue; // 4 = fully installed
      if (m[1] === '228980' || STEAM_TOOLS.test(s.name)) continue;
      const dir = path.join(apps, 'common', s.installdir || '');
      if (!s.installdir || !isDir(dir)) continue;
      seen.add(m[1]);
      const t = times[m[1]] || {};
      games.push({
        id: `steam:${m[1]}`, name: s.name, source: 'steam', steamId: m[1], dir,
        size: Number(s.sizeondisk) || 0,
        match: { dirs: [dir] },
        launch: { type: 'uri', target: `steam://rungameid/${m[1]}` },
        lastPlayed: Math.max(t.lastPlayed || 0, (Number(s.lastplayed) || 0) * 1000),
        playtime: t.playtime || 0,
        art: steamArt(steam, userIds, m[1])
      });
    }
  }
  return games;
}

/* ----------------------------------------------------------------- Epic -- */

function epicCatalog(localAppData, programData) {
  const items = {};
  const fresh = readJson(path.join(localAppData, 'com.epicgames.eglv2', 'cache', 'prod', 'catalog-cache.json'));
  for (const [id, v] of Object.entries(fresh?.items || {})) if (v?.item) items[id] = v.item;
  const old = read(path.join(programData, 'Epic', 'EpicGamesLauncher', 'Data', 'Catalog', 'catcache.bin'));
  if (old) {
    try {
      for (const i of JSON.parse(Buffer.from(old, 'base64').toString('utf8'))) items[i.id] ||= i;
    } catch { /* format changed: artwork then comes from the online lookup */ }
  }
  return items;
}

function epicImages(item) {
  const of = (type) => item?.keyImages?.find((k) => k.type === type && /^https:/.test(k.url))?.url;
  return { cover: of('DieselGameBoxTall'), wide: of('DieselGameBox'), logo: of('DieselGameBoxLogo') };
}

function scanEpic(uninstall, env) {
  const catalog = epicCatalog(env.LOCALAPPDATA || '', env.ProgramData || 'C:\\ProgramData');
  const last = {};
  const played = readJson(path.join(env.LOCALAPPDATA || '', 'com.epicgames.eglv2', 'last-played.json')) || {};
  for (const account of Object.values(played)) {
    for (const [k, when] of Object.entries(account || {})) last[k] = Math.max(last[k] || 0, Date.parse(when) || 0);
  }
  const games = new Map();
  const add = (ns, item, app, name, dir, size) => {
    if (!app || !name || !isDir(dir) || /^UE_|^QuixelBridge/i.test(app)) return;
    const key = ns && item ? `${ns}:${item}:${app}` : app;
    games.set(app, {
      id: `epic:${app}`, name, source: 'epic', dir: path.normalize(dir), size: size || 0,
      match: { dirs: [path.normalize(dir)] },
      launch: { type: 'uri', target: `com.epicgames.launcher://apps/${encodeURIComponent(key)}?action=launch&silent=true` },
      lastPlayed: last[key] || 0, playtime: 0, art: {}, remoteArt: epicImages(catalog[item])
    });
  };
  // The classic launcher writes one .item file per game.
  const manifests = path.join(env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  for (const e of list(manifests)) {
    if (!/\.item$/i.test(e.name)) continue;
    const m = readJson(path.join(manifests, e.name));
    if (!m || m.bIsIncompleteInstall || (m.MainGameAppName && m.MainGameAppName !== m.AppName)) continue;
    if (m.AppCategories && !m.AppCategories.includes('games')) continue;
    add(m.CatalogNamespace, m.CatalogItemId, m.AppName, m.DisplayName, m.InstallLocation, m.InstallSize);
  }
  // The newer launcher registers an uninstall entry whose link names the game.
  for (const u of uninstall) {
    const m = /com\.epicgames\.launcher:\/\/apps\/([^?"\s]+)\?action=uninstall/i.exec(u.uninstall || '');
    if (!m) continue;
    const [ns, item, app] = decodeURIComponent(m[1]).split(':');
    if (!games.has(app)) add(ns, item, app, u.name, u.dir);
  }
  return [...games.values()];
}

/* ----------------------------------------------------- Xbox / Game Pass -- */

/** The suffix Windows derives from a package's publisher (e.g. 8wekyb3d8bbwe). */
function publisherId(publisher) {
  const hash = crypto.createHash('sha256').update(Buffer.from(publisher, 'utf16le')).digest();
  let bits = '';
  for (let i = 0; i < 8; i++) bits += hash[i].toString(2).padStart(8, '0');
  bits += '0';
  let out = '';
  for (let i = 0; i < 65; i += 5) out += '0123456789abcdefghjkmnpqrstvwxyz'[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

const attr = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag || '')?.[1];
const unxml = (s) => s && s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e]));

function xboxRoots() {
  const roots = [];
  for (let c = 67; c <= 90; c++) {
    const drive = `${String.fromCharCode(c)}:\\`;
    let root = path.join(drive, 'XboxGames');
    try {
      const b = fs.readFileSync(path.join(drive, '.GamingRoot')); // "RGBX", a count, then a UTF-16 path
      const p = b.subarray(8).toString('utf16le').split('\0')[0];
      if (p) root = path.join(drive, p);
    } catch { /* no marker on this drive */ }
    if (isDir(root)) roots.push(root);
  }
  return roots;
}

function scanXbox(roots = xboxRoots()) {
  const games = [];
  for (const root of roots) {
    for (const e of list(root)) {
      const dir = path.join(root, e.name, 'Content');
      const cfgName = list(dir).find((f) => /^MicrosoftGame\.config$/i.test(f.name))?.name;
      const cfg = cfgName && read(path.join(dir, cfgName))?.replace(/<!--[\s\S]*?-->/g, '');
      const manifest = read(path.join(dir, 'appxmanifest.xml'))?.replace(/<!--[\s\S]*?-->/g, '');
      if (!cfg || !manifest) continue;
      if (/<AllowedProducts>|<TargetDeviceFamilyForDLC>/i.test(cfg) || !/<Executable\b/i.test(cfg)) continue; // add-on
      const identity = /<Identity\b[^>]*>/i.exec(manifest)?.[0];
      const appId = attr(/<Application\b[^>]*>/i.exec(manifest)?.[0], 'Id');
      const pkg = attr(identity, 'Name');
      const publisher = unxml(attr(identity, 'Publisher'));
      if (!pkg || !publisher || !appId) continue;
      const shell = /<ShellVisuals\b[^>]*>/i.exec(cfg)?.[0];
      const label = unxml(attr(shell, 'DefaultDisplayName')) || '';
      const name = !label || /^ms-resource/i.test(label) ? e.name : label;
      const logo = attr(shell, 'Square480x480Logo') || attr(shell, 'Square150x150Logo');
      games.push({
        id: `xbox:${pkg}`, name, source: 'xbox', dir: path.join(root, e.name),
        match: { dirs: [path.join(root, e.name)], packages: [`${pkg}_`] },
        launch: { type: 'aumid', target: `${pkg}_${publisherId(publisher)}!${appId}` },
        storeId: /<StoreId>\s*([A-Z0-9]{12})\s*<\/StoreId>/i.exec(cfg)?.[1],
        lastPlayed: 0, playtime: 0, art: { icon: logo && isFile(path.join(dir, logo)) ? path.join(dir, logo) : undefined }
      });
    }
  }
  return games;
}

/* ---------------------------------------------- GOG, Ubisoft, EA, Riot -- */

function scanGog(rows) {
  return rows.filter((g) => g.id && g.name && !g.dependsOn && isFile(g.exe)).map((g) => ({
    id: `gog:${g.id}`, name: g.name, source: 'gog', dir: g.dir, match: { dirs: [g.dir] },
    launch: { type: 'exe', target: g.exe, args: g.args ? g.args.split(/\s+/) : [], cwd: g.dir },
    lastPlayed: 0, playtime: 0, art: {}
  }));
}

function scanUbisoft(rows, uninstall) {
  return rows.filter((g) => g.id && isDir(g.dir)).map((g) => {
    const dir = path.normalize(g.dir).replace(/\\$/, '');
    const name = uninstall.find((u) => u.key === `Uplay Install ${g.id}`)?.name || path.basename(dir);
    return {
      id: `ubisoft:${g.id}`, name, source: 'ubisoft', dir, match: { dirs: [dir] },
      launch: { type: 'uri', target: `uplay://launch/${g.id}/0` }, lastPlayed: 0, playtime: 0, art: {}
    };
  });
}

/** EA and Battle.net games: their uninstall entry points at the game itself. */
function scanPublisherEntries(uninstall) {
  const out = [];
  for (const u of uninstall) {
    const ea = /electronic arts/i.test(u.publisher || '') && !/^(EA app|Origin|EA Desktop)/i.test(u.name);
    const bnet = /battle\.net.*--uid=/i.test(u.uninstall || '');
    const exe = (u.icon || '').replace(/^"|"?(,-?\d+)?$/g, '');
    if ((!ea && !bnet) || !isDir(u.dir) || !/\.exe$/i.test(exe) || !isFile(exe)) continue;
    const dir = path.normalize(u.dir);
    out.push({
      id: `${ea ? 'ea' : 'battlenet'}:${u.key}`, name: u.name, source: ea ? 'ea' : 'battlenet', dir,
      match: { dirs: [dir] }, launch: { type: 'exe', target: exe, cwd: path.dirname(exe) }, lastPlayed: 0, playtime: 0, art: {}
    });
  }
  return out;
}

const RIOT = { valorant: 'VALORANT', league_of_legends: 'League of Legends', bacon: 'Legends of Runeterra', lion: '2XKO', teamfighttactics: 'Teamfight Tactics' };

function scanRiot(programData = 'C:\\ProgramData') {
  const base = path.join(programData, 'Riot Games');
  const clients = readJson(path.join(base, 'RiotClientInstalls.json')) || {};
  const client = [clients.rc_live, clients.rc_default].find(isFile);
  if (!client) return [];
  const out = [];
  for (const e of list(path.join(base, 'Metadata'))) {
    const m = /^([a-z_]+)\.live$/.exec(e.name);
    if (!m || !RIOT[m[1]]) continue;
    const yaml = read(path.join(base, 'Metadata', e.name, `${e.name}.product_settings.yaml`)) || '';
    const dir = /product_install_full_path:\s*"?([^"\r\n]+)"?/.exec(yaml)?.[1];
    if (!isDir(dir)) continue; // Riot leaves this file behind after an uninstall
    out.push({
      id: `riot:${m[1]}`, name: RIOT[m[1]], source: 'riot', dir: path.normalize(dir), match: { dirs: [path.normalize(dir)] },
      launch: { type: 'exe', target: path.normalize(client), args: [`--launch-product=${m[1]}`, '--launch-patchline=live'] },
      lastPlayed: 0, playtime: 0, art: {}
    });
  }
  return out;
}

/** Roblox replaces its version folder on every update, so look it up each time. */
function findRoblox(env) {
  const base = path.join(env.LOCALAPPDATA || '', 'Roblox', 'Versions');
  return list(base).filter((e) => e.isDirectory())
    .map((e) => path.join(base, e.name, 'RobloxPlayerBeta.exe')).filter(isFile)
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

function scanRoblox(env) {
  if (!findRoblox(env)) return [];
  const dir = path.join(env.LOCALAPPDATA, 'Roblox', 'Versions');
  return [{
    id: 'roblox:player', name: 'Roblox', source: 'roblox', dir,
    match: { dirs: [dir], names: ['robloxplayerbeta.exe'] }, launch: { type: 'roblox' }, lastPlayed: 0, playtime: 0, art: {}
  }];
}

/* -------------------------------------------------------------- Together -- */

async function scanAll(env = process.env) {
  const reg = (await runScan('library')) || {};
  const un = arr(reg.uninstall);
  const parts = [
    () => scanSteam(reg.steam), () => scanEpic(un, env), () => scanXbox(), () => scanGog(arr(reg.gog)),
    () => scanUbisoft(arr(reg.ubisoft), un), () => scanPublisherEntries(un), () => scanRiot(env.ProgramData), () => scanRoblox(env)
  ];
  const games = [];
  const failed = [];
  for (const p of parts) {
    try { games.push(...p()); } catch (e) { failed.push(e.message); }
  }
  // Only Chromium browsers can open a site as a full-screen app window.
  const browser = /^"?([^"]+\\(?:chrome|msedge|brave|vivaldi|opera)\.exe)/i.exec(reg.browser || '')?.[1];
  return { games, failed, registry: !!reg.uninstall, browser: isFile(browser) ? browser : null };
}

/* ------------------------------------------------ Stores and media apps -- */

function findStores(env = process.env) {
  const pf = env.ProgramFiles || 'C:\\Program Files';
  const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const lad = env.LOCALAPPDATA || '';
  const first = (...f) => f.find(isFile);
  const out = [];
  const add = (id, name, launch, blurb) => launch && out.push({ id, name, launch, blurb });
  const exe = (...f) => { const t = first(...f); return t && { type: 'exe', target: t, cwd: path.dirname(t) }; };
  if (first(path.join(pf86, 'Steam', 'steam.exe'))) add('steam', 'Steam', { type: 'uri', target: 'steam://open/bigpicture' }, 'Opens Big Picture, which works with your controller');
  add('epic', 'Epic Games', exe(path.join(lad, 'Epic Games', 'Launcher', 'EpicGamesLauncher.exe'), path.join(pf86, 'Epic Games', 'Launcher', 'Portal', 'Binaries', 'Win64', 'EpicGamesLauncher.exe')));
  if (xboxRoots().length) add('xbox', 'Xbox', { type: 'aumid', target: 'Microsoft.GamingApp_8wekyb3d8bbwe!Microsoft.Xbox.App' }, 'Game Pass and your Xbox library');
  add('rockstar', 'Rockstar Games', exe(path.join(pf, 'Rockstar Games', 'Launcher', 'Launcher.exe')));
  add('gog', 'GOG Galaxy', exe(path.join(pf86, 'GOG Galaxy', 'GalaxyClient.exe')));
  add('ubisoft', 'Ubisoft Connect', exe(path.join(pf86, 'Ubisoft', 'Ubisoft Game Launcher', 'UbisoftConnect.exe')));
  add('ea', 'EA', exe(path.join(pf, 'Electronic Arts', 'EA Desktop', 'EA Desktop', 'EALauncher.exe')));
  add('battlenet', 'Battle.net', exe(path.join(pf86, 'Battle.net', 'Battle.net Launcher.exe')));
  add('geforce', 'GeForce NOW', exe(path.join(lad, 'NVIDIA Corporation', 'GeForceNOW', 'CEF', 'GeForceNOW.exe')));
  return out;
}

const MEDIA = [
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', color: '#d3121c', storeId: null },
  { id: 'netflix', name: 'Netflix', url: 'https://www.netflix.com', color: '#8f0a12', storeId: '9WZDNCRFJ3TJ' },
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com', color: '#137a3b', storeId: '9NCBCSZSJRSB' },
  { id: 'disney', name: 'Disney+', url: 'https://www.disneyplus.com', color: '#0b2a6b', storeId: '9NXQXXLFST89' },
  { id: 'prime', name: 'Prime Video', url: 'https://www.primevideo.com', color: '#0a5f94', storeId: '9P6RC76MSMMJ' },
  { id: 'twitch', name: 'Twitch', url: 'https://www.twitch.tv', color: '#5b2bb5', storeId: null },
  { id: 'crunchyroll', name: 'Crunchyroll', url: 'https://www.crunchyroll.com', color: '#c4560c', storeId: '9WZDNCRFJ15T' }
];

function findMedia(env = process.env) {
  const spotify = path.join(env.APPDATA || '', 'Spotify', 'Spotify.exe');
  return MEDIA.map((m) => ({
    ...m,
    launch: m.id === 'spotify' && isFile(spotify)
      ? { type: 'exe', target: spotify, cwd: path.dirname(spotify) }
      : { type: 'web', target: m.url }
  }));
}

/** Desktop and Start menu shortcuts the user may want to add as games. */
/* Windows' own tools are not games; its few real games are let through. */
const SYSTEM_APP = /^(microsoft\.|microsoftwindows\.|microsoftcorporationii\.|windows\.|msteams|microsoftteams)/i;
const SYSTEM_GAME = /minecraft|solitaire|mahjong|sudoku|jigsaw|minesweeper|forza|halo|flight|gears|ageof/i;

/** A Microsoft Store app's picture: the largest version of the tile logo in its manifest. */
function storeLogo(dir, appId) {
  try {
    const xml = fs.readFileSync(path.join(dir, 'AppxManifest.xml'), 'utf8');
    const block = xml.split(/<Application\s/).find((b) => new RegExp(`\\bId="${appId.replace(/[.]/g, '\\.')}"`).test(b)) || xml;
    const rel = /Square150x150Logo="([^"]+)"/.exec(block)?.[1] || /Square44x44Logo="([^"]+)"/.exec(block)?.[1];
    if (!rel) return null;
    const file = path.join(dir, rel);
    const stem = path.basename(file, path.extname(file)).toLowerCase();
    const folder = path.dirname(file);
    const scale = (n) => Number(/scale-(\d+)/i.exec(n)?.[1] || 100);
    const best = fs.readdirSync(folder)
      .filter((n) => n.toLowerCase().startsWith(stem) && /^(\.scale-\d+)?\.png$/i.test(n.slice(stem.length)))
      .sort((a, b) => scale(b) - scale(a))[0];
    return best ? path.join(folder, best) : null;
  } catch { return null; }
}

const ENGINE = /^(unreal ?engine|ue[45]?[ -]?game|unity|unity ?player|bootstrap ?packaged ?game|electron|game ?maker.*|godot.*|application|launcher|setup|game|java.*|microsoft.? windows.*)$/i;

/** The best name for a program: what it calls itself, else its file name tidied up. */
function pickName(file, info = {}) {
  const tidy = (s) => String(s || '').replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
  for (const n of [info.product, info.description].map(tidy)) if (n.length > 1 && n.length < 60 && !ENGINE.test(n)) return n;
  const base = path.basename(file, path.extname(file))
    .replace(/[-_ ]?(win(32|64)?|x64|x86|64bit|32bit|shipping|dx1[12]|vulkan|launcher)(?=$|[-_ ])/gi, '')
    .replace(/[-_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
  if (base && !ENGINE.test(base)) return base;
  // "Game.exe" says nothing, but the folder it is in usually does.
  const folder = path.dirname(file).split(/[\\/]/).reverse().find((d) => !/^(bin(aries)?|win(32|64)|x64|x86|retail|build|release|game|content|)$/i.test(d));
  return folder && !/:$/.test(folder) ? tidy(folder.replace(/_/g, ' ')) : base || 'Game';
}
async function nameOf(file) {
  return pickName(file, /\.exe$/i.test(file) ? (await runScan('info', '-File', file)) || {} : { product: path.basename(file, path.extname(file)) });
}

/* Places only games are installed to, and links that only start games. */
const GAME_PLACE = /\\(steamapps\\common|epic games(?!\\(launcher|epic online))|riot games|xboxgames|gog (galaxy\\)?games|ubisoft game launcher\\games|ea games|origin games|rockstar games(?!\\(launcher|social))|games?)\\/i;
const GAME_LINK = /^(steam:\/\/run|com\.epicgames\.launcher:\/\/apps|uplay:\/\/launch|goggalaxy:)/i;
const looksLikeGame = (l) => GAME_PLACE.test(l.target || '') || GAME_LINK.test(l.url || '');

async function findShortcuts() {
  const all = await runScan('shortcuts');
  const raw = arr(all?.links);
  const skip = /uninstall|readme|release notes|manual|website|support|documentation|^visit |license|faq|command prompt|powershell/i;
  const seen = new Set();
  const out = [];
  for (const l of raw.sort((a, b) => Number(b.desktop) - Number(a.desktop) || a.name.localeCompare(b.name))) {
    if (skip.test(l.name)) continue;
    if (l.url !== undefined ? /^(https?|file):/i.test(l.url) || !l.url : !/\.(exe|bat|cmd)$/i.test(l.target || '') || !isFile(l.target)) continue; // left behind by something uninstalled
    if (/\\windows\\(system32|syswow64)\\/i.test(l.target || '')) continue;
    const key = l.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: l.name, path: l.path, target: l.target || null, url: l.url || null, desktop: !!l.desktop, game: looksLikeGame(l) });
  }
  for (const a of arr(all?.apps)) {
    const [family, appId] = a.aumid.split('!');
    if (seen.has(a.name.toLowerCase()) || !isDir(a.dir) || (SYSTEM_APP.test(family) && !SYSTEM_GAME.test(family)) || /cw5n1h2txyewy$/.test(family)) continue;
    seen.add(a.name.toLowerCase());
    out.push({ name: a.name, aumid: a.aumid, dir: a.dir, logo: storeLogo(a.dir, appId), desktop: false, game: SYSTEM_GAME.test(family) || isFile(path.join(a.dir, 'MicrosoftGame.config')) });
  }
  return out.sort((a, b) => Number(b.desktop) - Number(a.desktop) || a.name.localeCompare(b.name));
}

module.exports = {
  scanAll, scanSteam, scanEpic, scanXbox, scanGog, scanUbisoft, scanPublisherEntries, scanRiot, findRoblox,
  findStores, findMedia, findShortcuts, nameOf, pickName, looksLikeGame, publisherId, isDir, isFile
};
