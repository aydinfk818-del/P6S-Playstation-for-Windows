// Reads every connected controller, the keyboard, and turns both into the same
// named actions. Buttons are named by position, so one map fits every brand:
//   south (✕ / A / Nintendo B)   east (○ / B / Nintendo A)
//   west  (□ / X / Nintendo Y)   north (△ / Y / Nintendo X)

export const BUTTONS = ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', 'guide'];
const DIRS = ['up', 'down', 'left', 'right'];
const MODELS = {
  '054c:05c4': 'DualShock 4', '054c:09cc': 'DualShock 4', '054c:0ba0': 'DualShock 4', '054c:0ce6': 'DualSense', '054c:0df2': 'DualSense Edge', '054c:0268': 'DualShock 3',
  '057e:2009': 'Switch Pro Controller', '057e:2006': 'Joy-Con (L)', '057e:2007': 'Joy-Con (R)', '057e:200e': 'Joy-Con pair',
  '057e:2069': 'Switch 2 Pro Controller', '057e:2066': 'Joy-Con 2 (R)', '057e:2067': 'Joy-Con 2 (L)', '057e:2017': 'SNES Controller', '057e:2019': 'N64 Controller'
};

/** Works out brand and a friendly name from the id the browser reports. */
export function identify(id) {
  const m = /vendor:\s*([0-9a-f]{4})\s*product:\s*([0-9a-f]{4})/i.exec(id) || /^([0-9a-f]{4})-([0-9a-f]{4})-/i.exec(id);
  const vendor = m?.[1].toLowerCase();
  const key = m ? `${vendor}:${m[2].toLowerCase()}` : null;
  const label = id.replace(/\s*\((?:[^()]*(?:vendor|standard gamepad)[^()]*)\)\s*/ig, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim();
  let brand = 'xbox';
  if (vendor === '054c' || /dualsense|dualshock|playstation|ps[345]\b/i.test(id)) brand = 'ps';
  else if (vendor === '057e' || /joy-con|pro controller|nintendo|switch/i.test(id)) brand = 'nintendo';
  else if (vendor && !/xinput|xbox/i.test(id) && /^wireless controller$/i.test(label)) brand = 'ps';
  const name = MODELS[key] || (/xinput|xbox/i.test(id) ? 'Xbox Controller' : label || 'Controller');
  return { brand, name, key: key || id };
}

const GUESS = { // common layout of older DirectInput pads that report no standard mapping
  south: { b: 1 }, east: { b: 2 }, west: { b: 0 }, north: { b: 3 }, l1: { b: 4 }, r1: { b: 5 }, l2: { b: 6 }, r2: { b: 7 }, select: { b: 8 }, start: { b: 9 }, l3: { b: 10 }, r3: { b: 11 }, guide: { b: 12 }
};
const HAT = { up: [-1, -0.714, 1], right: [-0.714, -0.429, -0.143], down: [-0.143, 0.143, 0.429], left: [0.429, 0.714, 1] };

const near = (a, b) => Math.abs(a - b) < 0.08;

function readBinding(pad, b) {
  if (!b) return false;
  if (b.b !== undefined) return !!pad.buttons[b.b]?.pressed || (pad.buttons[b.b]?.value || 0) > 0.5;
  const v = pad.axes[b.a];
  if (v === undefined) return false;
  return b.v !== undefined ? near(v, b.v) : v * b.d > 0.6;
}

/** Current button state of a pad as { south: true, ... }, whatever its layout. */
export function readPad(pad, map, held = {}) {
  const s = {};
  if (map) {
    for (const n of BUTTONS) s[n] = readBinding(pad, map[n]);
  } else if (pad.mapping === 'standard') {
    BUTTONS.forEach((n, i) => { const b = pad.buttons[i]; s[n] = !!b && (b.pressed || b.value > 0.5); });
  } else {
    for (const n of Object.keys(GUESS)) s[n] = readBinding(pad, GUESS[n]);
    const hat = pad.axes.length > 9 ? pad.axes[9] : undefined;
    if (hat !== undefined && hat >= -1.01 && hat <= 1.01) for (const d of DIRS) s[d] = HAT[d].some((v) => near(hat, v));
    for (const [i, d] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) s[d] ||= !!pad.buttons[i]?.pressed;
  }
  // The left stick works as a second d-pad. It lets go later than it catches, so it does not flicker.
  const [x = 0, y = 0] = pad.axes;
  const on = (d) => (held[d] ? 0.38 : 0.58);
  const horizontal = Math.abs(x) >= Math.abs(y);
  if (horizontal && x < -on('left')) s.left = true;
  if (horizontal && x > on('right')) s.right = true;
  if (!horizontal && y < -on('up')) s.up = true;
  if (!horizontal && y > on('down')) s.down = true;
  return s;
}

export class Input {
  /**
   * @param settings () => current settings   @param maps () => saved custom layouts
   * @param emit (action, info) => void       @param events { connected, disconnected, style, holdReturn }
   */
  constructor({ settings, maps, emit, events }) {
    Object.assign(this, { settings, maps, emit, events });
    this.pads = new Map(); // index -> { info, held, wait, repeatAt }
    this.last = null; // last controller used, or null for keyboard and mouse
    this.keyboard = true;
    this.capture = null; // when set, raw pads go here instead (layout wizard, controller test)
    this.recent = {}; // button -> { at, by }, to spot one pad showing up as two
    this.pointer = { x: 0, y: 0 };
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('gamepadconnected', () => this.poll());
    addEventListener('pointermove', (e) => {
      if (Math.hypot(e.screenX - this.pointer.x, e.screenY - this.pointer.y) < 6) return;
      this.pointer = { x: e.screenX, y: e.screenY };
      document.body.classList.remove('no-mouse');
    });
    this.loop();
  }

  loop() {
    this.poll();
    setTimeout(() => this.loop(), document.hasFocus() ? 8 : 80);
  }

  get list() {
    return [...navigator.getGamepads()].filter((p) => p && p.connected && this.pads.has(p.index)).map((p) => ({ pad: p, ...this.pads.get(p.index).info }));
  }

  /** Which button set to draw: 'ps', 'xbox' or 'nintendo'. */
  get style() {
    const g = this.settings().glyphs;
    if (g !== 'auto') return g;
    return this.last?.brand || 'ps';
  }

  confirmButton(brand) {
    const c = this.settings().confirm;
    if (c !== 'auto') return c;
    return brand === 'nintendo' ? 'east' : 'south'; // A confirms on Nintendo pads, and A is on the right
  }

  poll(now = performance.now()) {
    const focused = document.hasFocus();
    const present = new Set();
    for (const pad of navigator.getGamepads()) {
      if (!pad || !pad.connected) continue;
      present.add(pad.index);
      let st = this.pads.get(pad.index);
      if (!st || st.id !== pad.id) {
        st = { id: pad.id, info: identify(pad.id), held: {}, echo: {}, wait: true, repeat: {}, holdSince: 0 };
        this.pads.set(pad.index, st);
        this.events.connected(st.info);
      }
      const now2 = readPad(pad, this.maps()[st.info.key], st.held);

      if (this.capture && focused) { this.capture(pad, now2, st); st.held = now2; continue; }
      if (!focused) { this.holdToReturn(st, now2, now); st.held = now2; st.wait = true; continue; }
      if (st.wait) { // ignore buttons still down from before P6S had focus
        if (Object.values(now2).some(Boolean)) { st.held = now2; continue; }
        st.wait = false;
      }
      this.edges(st, now2, now);
      this.scroll(pad);
      st.held = now2;
    }
    for (const [i, st] of this.pads) {
      if (present.has(i)) continue;
      this.pads.delete(i);
      if (this.last === st.info) this.last = null;
      this.events.disconnected(st.info);
    }
  }

  edges(st, s, now) {
    for (const n of BUTTONS) {
      if (s[n] && !st.held[n]) {
        // DS4Windows and Steam Input add a virtual pad beside the real one, so each press arrives twice.
        const r = this.recent[n];
        st.echo[n] = !!r && r.by !== st && now - r.at < 70;
        if (st.echo[n]) continue;
        this.recent[n] = { at: now, by: st };
        this.use(st.info);
        st.repeat[n] = now + 360;
        this.fire(n, st.info, false);
      } else if (s[n] && !st.echo[n] && DIRS.includes(n) && now >= st.repeat[n]) {
        st.repeat[n] = now + 85;
        this.fire(n, st.info, true);
      }
    }
  }

  fire(n, info, repeat) {
    const ok = this.confirmButton(info.brand);
    const action = n === ok ? 'confirm' : n === 'south' || n === 'east' ? 'back' : n;
    this.emit(action, { repeat, pad: info });
  }

  scroll(pad) {
    const y = pad.mapping === 'standard' ? pad.axes[3] || 0 : 0;
    if (Math.abs(y) > 0.25) this.emit('scroll', { amount: (y - Math.sign(y) * 0.25) * 18 });
  }

  /** While a game is in front: hold both centre buttons (or PS / Home) for a second to come back. */
  holdToReturn(st, s, now) {
    const held = (s.select && s.start) || (s.guide && st.info.brand !== 'xbox');
    if (!held || !this.settings().holdToReturn) { st.holdSince = 0; return; }
    st.holdSince ||= now;
    if (st.holdSince > 0 && now - st.holdSince > 1000) { st.holdSince = Infinity; this.events.holdReturn(); }
  }

  use(info) {
    document.body.classList.add('no-mouse');
    const changed = this.last !== info || this.keyboard;
    this.last = info;
    this.keyboard = false;
    if (changed) this.events.style();
  }

  key(e) {
    if (e.target.matches?.('input')) return;
    const map = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', ' ': 'confirm', Escape: 'back', Backspace: 'back',
      q: 'l1', e: 'r1', PageUp: 'l1', PageDown: 'r1', Tab: 'start', f: 'north', '/': 'north', x: 'west', F1: 'select', Home: 'select'
    };
    const typing = this.onType?.(e);
    if (typing) { e.preventDefault(); return; }
    if (e.key === 'F11') { this.emit('fullscreen', {}); e.preventDefault(); return; }
    const action = map[e.key] || map[e.key.toLowerCase()];
    if (!action || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    document.body.classList.add('no-mouse');
    if (!this.keyboard) { this.keyboard = true; this.events.style(); }
    if (e.repeat && !DIRS.includes(action)) return;
    this.emit(action, { repeat: e.repeat, keyboard: true });
  }

  rumble(kind = 'tick') {
    if (!this.settings().vibration || this.keyboard || !this.last) return;
    const entry = this.list.find((p) => p.key === this.last.key);
    const [duration, strongMagnitude, weakMagnitude] = { tick: [18, 0, 0.22], bump: [60, 0.25, 0.3], launch: [260, 0.55, 0.45] }[kind];
    entry?.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude, weakMagnitude }).catch(() => {});
  }
}
