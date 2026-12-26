'use strict';
// Starts games and watches the process list to know when they open and close.
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');

const HELPERS = /crash|easyanticheat|eosbootstrapper|redist|vc_?redist|dxsetup|gamelaunchhelper|unins\d*/i;
const START_TIMEOUT = 150000;
/** Splits typed launch arguments the way Windows does: spaces separate, quotes keep words together. */
function splitArgs(text) {
  const out = [];
  let cur = '';
  let open = false; // inside quotes
  let any = false;
  for (const c of String(text || '')) {
    if (c === '"') { open = !open; any = true; } else if (/\s/.test(c) && !open) { if (any) out.push(cur); cur = ''; any = false; } else { cur += c; any = true; }
  }
  if (any) out.push(cur);
  return out;
}
const joinArgs = (list) => (list || []).map((a) => (a === '' || /\s/.test(a) ? `"${a}"` : a)).join(' ');

const URI_OK = /^(steam|com\.epicgames\.launcher|uplay|goggalaxy|origin2?|battlenet|https?):/i;

class Player extends EventEmitter {
  /**
   * @param native  process and window lookups (see native.js)
   * @param deps    { games(), openExternal(uri), openPath(file), openWith(file, args, cwd), findRoblox(), browser() }
   */
  constructor(native, deps) {
    super();
    this.native = native;
    this.deps = deps;
    this.active = new Map(); // id -> { state, since, seen, launched, missing, ours }
    this.timer = null;
  }

  start() { this.schedule(1000); }
  stop() { clearTimeout(this.timer); this.timer = null; }

  schedule(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      try { this.poll(); } catch (e) { this.emit('problem', e); }
      this.schedule(this.active.size ? 2000 : 8000);
    }, ms);
  }

  async launch(game) {
    if (this.active.get(game.id)?.state === 'running') return this.focus(game.id);
    await this.run(game.launch);
    this.active.set(game.id, { state: 'starting', launched: Date.now(), since: 0, seen: 0, missing: 0, ours: true });
    this.emit('change');
    this.schedule(1500);
    return true;
  }

  async run(l) {
    switch (l.type) {
      case 'uri':
        if (!URI_OK.test(l.target)) throw new Error('That kind of link cannot be opened from P6S.');
        return this.deps.openExternal(l.target);
      case 'web': {
        const b = this.deps.browser();
        if (!b) return this.deps.openExternal(l.target);
        return this.spawn(b, [`--app=${l.target}`, '--start-fullscreen']);
      }
      case 'aumid':
        return this.spawn('explorer.exe', [`shell:AppsFolder\\${l.target}`]);
      case 'roblox': {
        const exe = this.deps.findRoblox();
        if (!exe) throw new Error('Roblox is no longer installed.');
        return this.spawn(exe, [], path.dirname(exe));
      }
      case 'exe':
        try {
          return await this.spawn(l.target, l.args || [], l.cwd || path.dirname(l.target));
        } catch (e) {
          if (e.code === 'ENOENT') throw new Error('The game file is missing. It may have been moved or uninstalled.');
          // Needs administrator approval, which only Windows itself can ask for.
          if (!l.args?.length) return this.open(l.target);
          const problem = await this.deps.openWith(l.target, joinArgs(l.args), l.cwd || path.dirname(l.target));
          if (problem) throw new Error(problem);
          return undefined;
        }
      default:
        return this.open(l.target);
    }
  }

  async open(file) {
    const problem = await this.deps.openPath(file);
    if (problem) throw new Error(problem);
  }

  spawn(exe, args, cwd) {
    return new Promise((resolve, reject) => {
      const p = spawn(exe, args, { cwd, detached: true, stdio: 'ignore' });
      p.once('error', reject);
      p.once('spawn', () => { p.unref(); resolve(); });
    });
  }

  /** Processes that belong to a game. */
  static matches(game, procs) {
    const { dirs = [], names, packages = [], exes } = game.match || {};
    const roots = dirs.map((d) => d.toLowerCase().replace(/[\\/]+$/, '') + '\\');
    return procs.filter((p) => {
      const full = p.path.toLowerCase();
      const base = path.win32.basename(full);
      if (HELPERS.test(base)) return false;
      if (names && !names.includes(base)) return false;
      if (exes) return exes.includes(full);
      return roots.some((r) => full.startsWith(r)) || packages.some((k) => full.includes(`\\windowsapps\\${k.toLowerCase()}`));
    });
  }

  poll(now = Date.now()) {
    const procs = this.native.processes();
    let withWindow = null;
    let changed = false;
    for (const game of this.deps.games()) {
      const mine = Player.matches(game, procs);
      const st = this.active.get(game.id);
      if (!mine.length && !st) continue;
      if (mine.length) withWindow ||= new Set(this.native.windows().map((w) => w.pid));
      const alive = mine.some((p) => withWindow.has(p.pid));

      if (alive) {
        if (!st || st.state !== 'running') {
          const next = { state: 'running', since: now, seen: now, launched: st?.launched || now, missing: 0, ours: !!st?.ours };
          this.active.set(game.id, next);
          this.emit('started', game, next);
          changed = true;
        } else { st.seen = now; st.missing = 0; }
      } else if (st?.state === 'running') {
        // Launchers hand over to the real game, so allow a gap; longer if something is still loading.
        if (++st.missing >= (mine.length ? 12 : 4)) {
          this.active.delete(game.id);
          this.emit('ended', game, { ...st, seconds: Math.round((st.seen - st.since) / 1000) });
          changed = true;
        }
      } else if (st && now - st.launched > START_TIMEOUT) {
        this.active.delete(game.id);
        this.emit('timeout', game);
        changed = true;
      }
    }
    if (changed) this.emit('change');
  }

  gameWindows(id) {
    const game = this.deps.games().find((g) => g.id === id);
    if (!game) return [];
    const pids = new Set(Player.matches(game, this.native.processes()).map((p) => p.pid));
    return this.native.windows().filter((w) => pids.has(w.pid)).map((w) => w.hwnd);
  }

  focus(id) {
    const [front] = this.gameWindows(id);
    return front ? this.native.toFront(front) : false;
  }

  /** Asks the game to close, the same way its window's X button does. */
  close(id) {
    const wins = this.gameWindows(id);
    wins.forEach((w) => this.native.closeWindow(w));
    return wins.length > 0;
  }

  forget(id) {
    if (this.active.get(id)?.state === 'starting') { this.active.delete(id); this.emit('change'); }
  }

  snapshot() {
    return Object.fromEntries([...this.active].map(([id, s]) => [id, { state: s.state, since: s.since || s.launched }]));
  }
}

module.exports = { Player, splitArgs, joinArgs };
