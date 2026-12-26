// All sound is made here, so there are no audio files to ship. Menu sounds are
// drawn into memory once, then played back instantly: a hard, bright start and a
// quick stop, with no echo on the ones you hear while moving around.
let ctx, master, fx, air, musicBus;
let opts = { uiSounds: true, music: true, volume: 0.6 };
let musicOn = false;
let musicTimer = null;
let step = 0;
const baked = new Map();

/* ------------------------------------------------------------ Drawing -- */

/** Adds a struck tone: starts within a millisecond, then rings down over `ring` seconds. */
function ping(d, sr, { t = 0, f, a = 1, ring, attack = 0.0007, to = f, phase = 0 }) {
  const from = Math.floor(t * sr);
  const n = Math.min(d.length - from, Math.ceil((attack + ring * 7) * sr));
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const s = i / sr;
    ph += (2 * Math.PI * (to + (f - to) * Math.exp(-s / (ring * 0.6)))) / sr;
    const env = s < attack ? 0.5 - 0.5 * Math.cos((Math.PI * s) / attack) : Math.exp(-(s - attack) / ring);
    d[from + i] += Math.sin(ph) * env * a;
  }
}

/** Adds a burst of noise between two pitches: the click at the front of a sound, or a rush of air. */
function grain(d, sr, { t = 0, a = 1, ring, low = 2500, high = 16000, attack = 0.0002, seed = 7 }) {
  const from = Math.floor(t * sr);
  const n = Math.min(d.length - from, Math.ceil((attack + ring * 7) * sr));
  const lp = 1 - Math.exp((-2 * Math.PI * high) / sr);
  const hp = 1 - Math.exp((-2 * Math.PI * low) / sr);
  let r = seed; let l = 0; let b = 0;
  for (let i = 0; i < n; i++) {
    r = (r * 16807) % 2147483647;
    l += lp * ((r / 1073741823.5) - 1 - l);
    b += hp * (l - b);
    const s = i / sr;
    d[from + i] += (l - b) * a * (s < attack ? s / attack : Math.exp(-(s - attack) / ring));
  }
}

/** A clear bell note: the tone, its octave, and a glassy overtone that fades first. */
function bell(d, sr, { t = 0, f, a = 1, ring, side = 0 }) {
  ping(d, sr, { t, f: f * (1 + side * 0.0007), a, ring });
  ping(d, sr, { t, f: f * 2, a: a * 0.3, ring: ring * 0.5, phase: side });
  ping(d, sr, { t, f: f * 3.01, a: a * 0.13, ring: ring * 0.25 });
}
const click = (d, sr, a = 1, t = 0) => { grain(d, sr, { t, a: a * 1.5, ring: 0.0013 }); ping(d, sr, { t, f: 3300, a: a * 0.45, ring: 0.0028 }); };

/** len: seconds. peak: loudest point before the volume setting. air: how much room it gets. */
const SOUNDS = {
  move: { len: 0.075, peak: 0.3, draw(d, sr) { click(d, sr, 1.1); ping(d, sr, { f: 1650, a: 1, ring: 0.0085 }); ping(d, sr, { f: 3280, a: 0.65, ring: 0.0055 }); ping(d, sr, { f: 460, a: 0.4, ring: 0.009 }); } },
  type: { len: 0.045, peak: 0.24, draw(d, sr) { click(d, sr, 1); ping(d, sr, { f: 2350, a: 0.8, ring: 0.005 }); ping(d, sr, { f: 620, a: 0.35, ring: 0.006 }); } },
  edge: { len: 0.16, peak: 0.34, draw(d, sr) { grain(d, sr, { a: 0.7, ring: 0.003, low: 200, high: 1500 }); ping(d, sr, { f: 230, to: 150, a: 1, ring: 0.021 }); ping(d, sr, { f: 470, to: 330, a: 0.4, ring: 0.009 }); } },
  tab: { len: 0.32, peak: 0.3, air: 0.1, draw(d, sr, s) { click(d, sr, 0.7); bell(d, sr, { f: 1568, a: 0.75, ring: 0.028, side: s }); bell(d, sr, { t: 0.034, f: 2093, a: 0.9, ring: 0.045, side: s }); } },
  select: { len: 0.7, peak: 0.36, air: 0.14, draw(d, sr, s) { click(d, sr, 1); bell(d, sr, { f: 1318.5, a: 0.75, ring: 0.05, side: s }); bell(d, sr, { t: 0.042, f: 1975.5, a: 1, ring: 0.09, side: s }); } },
  back: { len: 0.5, peak: 0.32, air: 0.1, draw(d, sr, s) { click(d, sr, 0.8); bell(d, sr, { f: 1480, a: 0.8, ring: 0.034, side: s }); bell(d, sr, { t: 0.038, f: 987.8, a: 1, ring: 0.06, side: s }); } },
  open: { len: 0.7, peak: 0.3, air: 0.16, draw(d, sr, s) { click(d, sr, 0.6); grain(d, sr, { a: 0.32, ring: 0.045, attack: 0.03, low: 3000, high: 12000, seed: 11 + s }); bell(d, sr, { f: 1174.7, a: 0.7, ring: 0.045, side: s }); bell(d, sr, { t: 0.05, f: 1760, a: 0.9, ring: 0.075, side: s }); } },
  on: { len: 0.5, peak: 0.3, air: 0.08, draw(d, sr, s) { click(d, sr, 0.8); bell(d, sr, { f: 1568, a: 0.8, ring: 0.026, side: s }); bell(d, sr, { t: 0.055, f: 2349.3, a: 1, ring: 0.06, side: s }); } },
  off: { len: 0.45, peak: 0.28, air: 0.08, draw(d, sr, s) { click(d, sr, 0.8); bell(d, sr, { f: 2093, a: 0.8, ring: 0.024, side: s }); bell(d, sr, { t: 0.055, f: 1396.9, a: 1, ring: 0.05, side: s }); } },
  toast: { len: 1.3, peak: 0.26, air: 0.22, draw(d, sr, s) { click(d, sr, 0.4); bell(d, sr, { f: 1760, a: 0.8, ring: 0.12, side: s }); bell(d, sr, { t: 0.09, f: 2637, a: 0.9, ring: 0.17, side: s }); } },
  added: { len: 1.3, peak: 0.34, air: 0.2, draw(d, sr, s) { click(d, sr, 0.9); [1318.5, 1760, 2637].forEach((f, i) => bell(d, sr, { t: i * 0.065, f, a: 0.75 + i * 0.12, ring: 0.05 + i * 0.05, side: s })); } },
  error: { len: 0.6, peak: 0.36, draw(d, sr) { for (const [t, f] of [[0, 311], [0.12, 233]]) { grain(d, sr, { t, a: 0.5, ring: 0.003, low: 300, high: 2600 }); ping(d, sr, { t, f, a: 1, ring: 0.045 }); ping(d, sr, { t, f: f * 2, a: 0.45, ring: 0.022 }); ping(d, sr, { t, f: f * 3, a: 0.2, ring: 0.011 }); } } },
  launch: { len: 2.6, peak: 0.52, air: 0.3, draw(d, sr, s) {
    click(d, sr, 1.2);
    ping(d, sr, { f: 49, to: 73.4, a: 1.1, ring: 0.42, attack: 0.16 });
    grain(d, sr, { a: 0.5, ring: 0.22, attack: 0.34, low: 700, high: 7000, seed: 23 + s });
    [587.3, 880, 1174.7, 1760].forEach((f, i) => bell(d, sr, { t: 0.02 + i * 0.075, f, a: 0.5, ring: 0.26 + i * 0.05, side: s }));
  } },
  boot: { len: 4, peak: 0.42, air: 0.35, draw(d, sr, s) {
    [146.8, 220, 293.7, 440].forEach((f, i) => ping(d, sr, { t: 0.12 * i, f: f * (1 + s * 0.0012), a: 0.5, ring: 0.62, attack: 0.3, phase: s * i }));
    [880, 1174.7, 1760, 2349.3].forEach((f, i) => bell(d, sr, { t: 0.72 + i * 0.11, f, a: 0.32, ring: 0.36, side: s }));
    grain(d, sr, { a: 0.09, ring: 0.5, attack: 0.7, low: 3000, high: 12000, seed: 31 + s });
  } }
};
export const names = Object.keys(SOUNDS);

function bake(name) {
  if (baked.has(name)) return baked.get(name);
  const s = SOUNDS[name];
  const sr = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, Math.ceil(s.len * sr), sr);
  const sides = [0, 1].map((ch) => { const d = buffer.getChannelData(ch); s.draw(d, sr, ch); return d; });
  let top = 0;
  for (const d of sides) for (const v of d) top = Math.max(top, Math.abs(v));
  const tail = Math.floor(sr * 0.008);
  for (const d of sides) for (let i = 0; i < d.length; i++) d[i] *= (s.peak / top) * Math.min(1, (d.length - i) / tail);
  baked.set(name, buffer);
  return buffer;
}

/* ------------------------------------------------------------- Playing -- */

/** A room: noise that dies away, with the muddy low end taken out. */
function room(seconds, curve, low) {
  const c = ctx.createConvolver();
  const n = Math.ceil(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, curve); }
  c.buffer = ir;
  const cut = ctx.createBiquadFilter();
  cut.type = 'highpass';
  cut.frequency.value = low;
  c.connect(cut);
  return [c, cut];
}

export function buildGraph(c) {
  ctx = c;
  baked.clear();
  master = ctx.createGain();
  master.gain.value = opts.volume;
  master.connect(ctx.destination);
  fx = ctx.createGain();
  fx.connect(master); // straight through: nothing softens the attack
  const [small, smallOut] = room(0.9, 4, 900);
  air = small;
  smallOut.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  const [hall, hallOut] = room(3, 3.2, 180);
  const wet = ctx.createGain();
  wet.gain.value = 0.2;
  musicBus.connect(master);
  musicBus.connect(hall);
  hallOut.connect(wet).connect(master);
}

function ready() {
  if (!ctx) buildGraph(new AudioContext({ latencyHint: 'interactive' }));
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Draws every sound ahead of time, so none of them can cause a stutter later. */
export function prepare() { ready(); names.forEach(bake); }

/** pan: -1 left to 1 right. soft: quieter, for repeats while a direction is held. */
export function play(name, { pan = 0, soft = false } = {}) {
  if (!opts.uiSounds) return;
  ready();
  const s = ctx.createBufferSource();
  s.buffer = bake(name);
  if (name === 'move' || name === 'type') s.playbackRate.value = 0.985 + Math.random() * 0.03; // never quite the same twice
  const g = ctx.createGain();
  g.gain.value = soft ? 0.55 : 1;
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  s.connect(g).connect(p).connect(fx);
  if (SOUNDS[name].air) { const send = ctx.createGain(); send.gain.value = SOUNDS[name].air * 0.5; p.connect(send).connect(air); }
  s.start();
}

/* --------------------------------------------------------------- Music -- */

/* Slow, soft chords: Dmaj9, Bm9, Gmaj9, A6. */
const CHORDS = [[73.4, 146.8, 220, 277.2, 329.6], [61.7, 146.8, 185, 220, 277.2], [98, 146.8, 185, 246.9, 440], [110, 164.8, 185, 246.9, 277.2]];
const CHORD_LEN = 9;

export function chord(i) {
  const notes = CHORDS[i % CHORDS.length];
  const at = ctx.currentTime + 0.05;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, at);
  lp.frequency.linearRampToValueAtTime(1100, at + CHORD_LEN * 0.55);
  lp.frequency.linearRampToValueAtTime(420, at + CHORD_LEN + 3);
  lp.connect(musicBus);
  notes.forEach((f, n) => {
    for (const cents of [-5, 5]) {
      const peak = (n === 0 ? 0.05 : 0.026);
      note({ f, cents, type: n === 0 ? 'sine' : 'triangle', at, out: lp }, [[0, 0], [3 + n * 0.3, peak], [CHORD_LEN - 1, peak], [CHORD_LEN + 3.5, 0]]);
    }
  });
  note({ f: notes[2 + (i % 3)] * 4, at: at + 2.5 + (i % 4) * 0.7, out: musicBus }, [[0, 0], [0.4, 0.011], [3.2, 0]]);
}
function note({ f, cents = 0, type = 'sine', at, out }, shape) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = cents;
  shape.forEach(([t, v], i) => (i ? g.gain.linearRampToValueAtTime(v, at + t) : g.gain.setValueAtTime(v, at)));
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + shape.at(-1)[0] + 0.1);
}

function tick() {
  chord(step++);
  musicTimer = setTimeout(tick, CHORD_LEN * 1000);
}

function applyMusic() {
  const want = musicOn && opts.music;
  if (want) ready();
  if (!ctx) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(want ? 0.55 : 0, ctx.currentTime, want ? 1.2 : 0.25);
  if (want && !musicTimer) tick();
  if (!want && musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
}

/** Turns the background music on or off for the current screen. */
export function music(on) { musicOn = on; applyMusic(); }

export function configure(s) {
  opts = { uiSounds: s.uiSounds, music: s.music, volume: s.volume };
  if (master) master.gain.setTargetAtTime(opts.volume, ctx.currentTime, 0.05);
  applyMusic();
}
