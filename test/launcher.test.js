'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseVdf } = require('../src/main/vdf');
const { bbcode, norm, webpAlpha } = require('../src/main/art');
const { Player, splitArgs, joinArgs } = require('../src/main/play');
const { Store } = require('../src/main/store');
const s = require('../src/main/sources');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'p6s-'));
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

test('vdf: nested blocks, escapes and mixed-case keys', () => {
  const v = parseVdf('"AppState"\n{\n "Name" "A \\"B\\"" "InstallDir" "C:\\\\x"\n "sub" { "K" "1" }\n}');
  assert.deepEqual(v, { appstate: { name: 'A "B"', installdir: 'C:\\x', sub: { k: '1' } } });
});

test('steam: finds games in every library, skips tools, partial installs and missing folders', () => {
  const root = temp(); const second = temp();
  const acf = (id, name, flags, dir) => `"AppState" { "appid" "${id}" "name" "${name}" "StateFlags" "${flags}" "installdir" "${dir}" "LastPlayed" "1700000000" "SizeOnDisk" "5000000000" }`;
  put(path.join(root, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders" { "0" { "path" "${root.replace(/\\/g, '\\\\')}" } "1" { "path" "${second.replace(/\\/g, '\\\\')}" } }`);
  put(path.join(root, 'steamapps', 'appmanifest_10.acf'), acf(10, 'One', 4, 'One'));
  put(path.join(root, 'steamapps', 'appmanifest_11.acf'), acf(11, 'Gone', 4, 'Gone'));
  put(path.join(root, 'steamapps', 'appmanifest_12.acf'), acf(12, 'Downloading', 1026, 'Half'));
  put(path.join(root, 'steamapps', 'appmanifest_13.acf'), acf(13, 'Proton 9.0', 4, 'Proton'));
  put(path.join(second, 'steamapps', 'appmanifest_20.acf'), acf(20, 'Two', 4, 'Two'));
  for (const d of [[root, 'One'], [root, 'Half'], [root, 'Proton'], [second, 'Two']]) fs.mkdirSync(path.join(d[0], 'steamapps', 'common', d[1]), { recursive: true });
  put(path.join(root, 'userdata', '99', 'config', 'localconfig.vdf'), '"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { "10" { "Playtime" "90" "LastPlayed" "1800000000" } } } } } }');
  put(path.join(root, 'appcache', 'librarycache', '10', 'abc', 'library_hero.jpg'), 'x');
  put(path.join(root, 'userdata', '99', 'config', 'grid', '10p.png'), 'x');
  const g = s.scanSteam(root);
  assert.deepEqual(g.map((x) => x.name).sort(), ['One', 'Two']);
  const one = g.find((x) => x.name === 'One');
  assert.equal(one.playtime, 5400);
  assert.equal(one.lastPlayed, 1800000000000);
  assert.match(one.art.hero, /library_hero\.jpg$/);
  assert.match(one.art.cover, /10p\.png$/);
});

test('epic: reads classic manifests and new-style uninstall links without duplicates', () => {
  const data = temp(); const local = temp(); const games = temp();
  fs.mkdirSync(path.join(games, 'A')); fs.mkdirSync(path.join(games, 'B'));
  put(path.join(data, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests', 'a.item'), JSON.stringify({ CatalogNamespace: 'ns', CatalogItemId: 'it', AppName: 'AppA', DisplayName: 'Game A', InstallLocation: path.join(games, 'A'), AppCategories: ['games'] }));
  const link = (k) => `"C:\\x\\EpicGamesLauncher.exe" "com.epicgames.launcher://apps/${k}?action=uninstall"`;
  const g = s.scanEpic([
    { name: 'Game A', dir: path.join(games, 'A'), uninstall: link('ns:it:AppA') }, { name: 'Game B', dir: path.join(games, 'B'), uninstall: link('n2:i2:AppB') },
    { name: 'Removed', dir: path.join(games, 'Nope'), uninstall: link('n3:i3:AppC') }, { name: 'Unreal', dir: games, uninstall: link('ue:x:UE_5.4') }
  ], { ProgramData: data, LOCALAPPDATA: local });
  assert.deepEqual(g.map((x) => x.id), ['epic:AppA', 'epic:AppB']);
  assert.equal(g[1].launch.target, 'com.epicgames.launcher://apps/n2%3Ai2%3AAppB?action=launch&silent=true');
});

test('xbox: works out the app id, reads the name and skips add-ons', () => {
  assert.equal(s.publisherId('CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US'), '8wekyb3d8bbwe');
  const root = temp();
  const pkg = (dir, cfg) => {
    put(path.join(root, dir, 'Content', 'MicrosoftGame.config'), cfg);
    put(path.join(root, dir, 'Content', 'appxmanifest.xml'), '<Package><Identity Name="Studio.Game" Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"/><Applications><Application Id="Game" Executable="x.exe"/></Applications></Package>');
  };
  pkg('Real', '<Game><ExecutableList><Executable Name="g.exe" Id="Game"/></ExecutableList><ShellVisuals DefaultDisplayName="Tom &amp; Jerry"/><StoreId>9NBLGGH2JHXJ</StoreId></Game>');
  pkg('Dlc', '<Game><ShellVisuals DefaultDisplayName="Extra"/><AllowedProducts><AllowedProduct>9N7271QN4SGB</AllowedProduct></AllowedProducts></Game>');
  const g = s.scanXbox([root]);
  assert.equal(g.length, 1);
  assert.equal(g[0].name, 'Tom & Jerry');
  assert.equal(g[0].launch.target, 'Studio.Game_8wekyb3d8bbwe!Game');
  assert.equal(g[0].storeId, '9NBLGGH2JHXJ');
});

test('gog, ubisoft and ea entries need files that exist', () => {
  const d = temp(); const exe = path.join(d, 'g.exe'); put(exe, 'x');
  assert.equal(s.scanGog([{ id: '1', name: 'G', dir: d, exe, args: '' }, { id: '2', name: 'DLC', dir: d, exe, dependsOn: '1' }, { id: '3', name: 'X', dir: d, exe: 'C:\\no.exe' }]).length, 1);
  const u = s.scanUbisoft([{ id: '635', dir: d }, { id: '9', dir: 'C:\\nope' }], [{ key: 'Uplay Install 635', name: 'Siege' }]);
  assert.deepEqual(u.map((x) => [x.name, x.launch.target]), [['Siege', 'uplay://launch/635/0']]);
  const e = s.scanPublisherEntries([{ name: 'FC', publisher: 'Electronic Arts', key: 'k', dir: d, icon: `"${exe}",0` }, { name: 'EA app', publisher: 'Electronic Arts', key: 'z', dir: d, icon: exe }]);
  assert.deepEqual(e.map((x) => [x.name, x.launch.target]), [['FC', exe]]);
});

test('news markup becomes safe blocks', () => {
  const b = bbcode('[p]Hi [b]there[/b][/p][img src="{STEAM_CLAN_IMAGE}/1/a.jpg"][/img][img]https://evil.example/x.png[/img][list][*]One[/*][/list]<script>x</script>');
  assert.deepEqual(b.map((x) => x.type), ['p', 'img', 'li', 'p']);
  assert.equal(b[0].text, 'Hi there');
  assert.ok(!JSON.stringify(b).includes('evil') && !JSON.stringify(b).includes('<script'));
  assert.equal(norm('Fall Guys™: X'), 'fall guys x');
});

test('player: follows a game from launch to exit, through a launcher hand-over', () => {
  const game = { id: 'g', match: { dirs: ['C:\\Games\\Foo'] } };
  let procs = []; let wins = [];
  const p = new Player({ processes: () => procs, windows: () => wins }, { games: () => [game] });
  const seen = [];
  for (const e of ['started', 'ended', 'timeout']) p.on(e, (g, st) => seen.push([e, st?.seconds]));
  p.active.set('g', { state: 'starting', launched: 0, since: 0, seen: 0, missing: 0, ours: true });
  procs = [{ pid: 1, path: 'C:\\Games\\Foo\\UnityCrashHandler64.exe' }, { pid: 9, path: 'C:\\Games\\Foobar\\other.exe' }]; wins = [{ pid: 1 }, { pid: 9 }];
  p.poll(1000);
  assert.deepEqual(seen, [], 'helpers and look-alike folders do not count');
  procs = [{ pid: 2, path: 'c:\\games\\foo\\bin\\foo.exe' }]; wins = [];
  p.poll(2000);
  assert.deepEqual(seen, [], 'waits for a window');
  wins = [{ pid: 2 }]; p.poll(4000);
  assert.deepEqual(seen, [['started', undefined]]);
  procs = []; p.poll(6000); p.poll(8000);
  procs = [{ pid: 3, path: 'C:\\Games\\Foo\\real.exe' }]; wins = [{ pid: 3 }]; p.poll(10000); p.poll(64000);
  assert.equal(seen.length, 1, 'a short gap is not an exit');
  procs = []; for (let t = 66000; t < 76000; t += 2000) p.poll(t);
  assert.deepEqual(seen[1], ['ended', 60]);
  p.active.set('g', { state: 'starting', launched: 0, since: 0, seen: 0, missing: 0, ours: true });
  p.poll(200000);
  assert.equal(seen[2][0], 'timeout');
});

test('player: refuses unknown link types', async () => {
  const p = new Player({}, { openExternal: () => assert.fail('opened') });
  await assert.rejects(p.run({ type: 'uri', target: 'file:///c:/x.exe' }));
});

test('store: survives a damaged file by using the backup', () => {
  const f = path.join(temp(), 'p6s.json');
  const a = new Store(f); a.data.settings.theme = 'ember'; a.flush(); a.data.settings.theme = 'teal'; a.flush();
  fs.writeFileSync(f, '{ broken');
  assert.equal(new Store(f).data.settings.theme, 'ember');
  assert.equal(new Store(path.join(temp(), 'none.json')).data.settings.theme, 'cobalt');
});

test('adding a file: works out a sensible name', () => {
  const n = s.pickName;
  assert.equal(n('D:\\x\\eldenring.exe', { product: 'ELDEN RING™', description: 'x' }), 'ELDEN RING');
  assert.equal(n('D:\\x\\DeadByDaylight-Win64-Shipping.exe', { product: 'UnrealEngine', description: 'BootstrapPackagedGame' }), 'Dead By Daylight');
  assert.equal(n('D:\\Games\\Cool Quest\\bin\\Win64\\Game.exe', { product: 'Unity', description: '' }), 'Cool Quest');
  assert.equal(n('D:\\Game.exe'), 'Game');
});

test('artwork: a Steam page picked by hand wins over local pictures, and lasts', async () => {
  const { Art } = require('../src/main/art');
  const a = new Art(temp(), () => false); // online lookups off: an explicit choice still works
  let asked = 0;
  a.json = async (u) => { asked += 1; assert.match(u, /appdetails\?appids=77/); return { 77: { data: { short_description: 'Chosen.', developers: ['Dev'], header_image: 'h' } } }; };
  a.image = async (u) => (u && /77|^h$/.test(u) ? `C:\\art\\${u.split('/').pop()}` : undefined);
  const g = { id: 'epic:A', name: 'A', source: 'epic', art: { cover: 'C:\\local.jpg', icon: 'C:\\i.png' } };
  assert.equal((await a.resolve(g)).cover, 'C:\\local.jpg');
  assert.equal(asked, 0, 'nothing is sent while lookups are off');
  const r = await a.resolve({ ...g, artId: '77' });
  assert.deepEqual([r.cover, r.icon, r.description], ['C:\\art\\library_600x900_2x.jpg', 'C:\\i.png', 'Chosen.']);
  await a.resolve({ ...g, artId: '77' });
  assert.equal(asked, 1, 'the choice is remembered');
});

test('launch arguments: quotes keep words together, and the text survives a round trip', () => {
  assert.deepEqual(splitArgs('  --play   --profile "My Mod" -x="a b" "" '), ['--play', '--profile', 'My Mod', '-x=a b', '']);
  assert.deepEqual(splitArgs(''), []);
  assert.deepEqual(splitArgs('-dir "C:\\Games\\My Game\\"'), ['-dir', 'C:\\Games\\My Game\\']);
  for (const t of ['--play', '--profile "My Mod" -w 1920', '""']) assert.equal(joinArgs(splitArgs(t)), t);
  assert.equal(joinArgs(undefined), '');
});

test('launch arguments: kept when a game needs administrator approval', async () => {
  const seen = [];
  const p = new Player({}, { openPath: (f) => { seen.push(['path', f]); return ''; }, openWith: (...a) => { seen.push(a); return ''; } });
  p.spawn = () => Promise.reject(Object.assign(new Error('no'), { code: 'EACCES' }));
  await p.run({ type: 'exe', target: 'C:\\g\\a.exe', args: ['--play', 'My Mod'], cwd: 'C:\\g' });
  await p.run({ type: 'exe', target: 'C:\\g\\a.exe', args: [], cwd: 'C:\\g' });
  assert.deepEqual(seen, [['C:\\g\\a.exe', '--play "My Mod"', 'C:\\g'], ['path', 'C:\\g\\a.exe']]);
  p.deps.openWith = () => 'declined';
  await assert.rejects(p.run({ type: 'exe', target: 'C:\\g\\a.exe', args: ['x'] }), /declined/);
});

test('pictures: knows which WebP files are see-through', () => {
  const dir = temp();
  const webp = (kind, at, bits) => { const b = Buffer.alloc(40); b.write('RIFF', 0); b.write('WEBP', 8); b.write(kind, 12); b[at] = bits; const f = path.join(dir, `${kind.trim()}${bits}.webp`); fs.writeFileSync(f, b); return f; };
  assert.equal(webpAlpha(webp('VP8X', 20, 0x10)), true);
  assert.equal(webpAlpha(webp('VP8X', 20, 0x00)), false);
  assert.equal(webpAlpha(webp('VP8L', 24, 0x10)), true);
  assert.equal(webpAlpha(webp('VP8 ', 20, 0xff)), false);
  put(path.join(dir, 'a.jpg'), 'nope');
  assert.equal(webpAlpha(path.join(dir, 'a.jpg')), false);
});
