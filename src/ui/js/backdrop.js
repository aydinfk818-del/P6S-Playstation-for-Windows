// Animated background: flowing ribbons of light (WebGL) with drifting embers on
// top (2D canvas). It stops drawing completely while a game is in front.
const THEMES = { // deep, mid, light
  cobalt: [[0.008, 0.02, 0.13], [0.02, 0.09, 0.5], [0.32, 0.55, 1.0]],
  graphite: [[0.05, 0.052, 0.062], [0.17, 0.175, 0.2], [0.72, 0.74, 0.8]],
  ember: [[0.055, 0.022, 0.022], [0.32, 0.1, 0.055], [1.0, 0.62, 0.36]],
  violet: [[0.035, 0.016, 0.1], [0.2, 0.065, 0.42], [0.74, 0.5, 1.0]],
  teal: [[0.008, 0.042, 0.058], [0.015, 0.24, 0.28], [0.36, 0.92, 0.86]]
};
export const THEME_NAMES = Object.keys(THEMES);

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `
precision highp float;
uniform vec2 res; uniform float t; uniform float beam;
uniform vec3 deep, mid, lite;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = gl_FragCoord.xy / res;
  float ar = res.x / res.y;
  vec2 p = vec2(uv.x * ar, uv.y);
  float glow = exp(-2.4 * length((uv - vec2(0.72, 0.42)) * vec2(1.0, 1.35)));
  vec3 col = mix(deep, mid, glow * 0.85 + 0.16 * uv.y);
  float ribbons = 0.0;
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    float y = 0.36 + f * 0.035
      + 0.13 * sin(p.x * (1.25 + f * 0.13) + t * (0.16 + f * 0.021) + f * 0.9)
      + 0.05 * sin(p.x * 2.9 - t * 0.21 + f * 1.7);
    float d = abs(uv.y - y);
    ribbons += (0.0011 + 0.0006 * f) / (d + 0.004) * (0.55 + 0.45 * sin(p.x * 1.3 + f * 2.0 + t * 0.3));
    ribbons += 0.10 * exp(-26.0 * d) * smoothstep(0.0, 0.9, uv.x);
  }
  col += lite * clamp(ribbons, 0.0, 1.2) * 0.34 * (1.0 - beam);
  // A warm spotlight from the top left, used on the welcome screens.
  vec2 o = vec2(0.17, 1.12);
  vec2 v = (uv - o) * vec2(ar, 1.0);
  float a = atan(v.x, -v.y);
  float cone = exp(-pow((a + 0.02) * 3.4, 2.0)) + 0.35 * exp(-pow((a - 0.42) * 5.0, 2.0)) + 0.18 * exp(-pow((a + 0.36) * 6.0, 2.0));
  float fall = exp(-1.55 * length(v));
  vec3 night = mix(vec3(0.034, 0.038, 0.066), vec3(0.09, 0.092, 0.11), exp(-1.5 * length((uv - vec2(0.2, 0.35)) * vec2(1.2, 1.0))));
  night += vec3(0.93, 0.70, 0.62) * cone * fall * (0.86 + 0.05 * sin(t * 0.5));
  night += vec3(0.20, 0.23, 0.25) * exp(-11.0 * abs(uv.y - 0.13 - 0.01 * sin(p.x * 2.0 + t * 0.2))) * exp(-1.9 * uv.x);
  col = mix(col, night, beam);
  col *= 1.0 - 0.32 * pow(length(uv - 0.5) * 1.25, 2.2);
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Backdrop {
  constructor(glCanvas, dotCanvas) {
    this.gl = glCanvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    this.glCanvas = glCanvas;
    this.dots = dotCanvas;
    this.c = dotCanvas.getContext('2d');
    this.beam = 1; this.beamTo = 1;
    this.theme = THEMES.cobalt.map((c) => [...c]);
    this.themeTo = THEMES.cobalt;
    this.covered = false; // true when game artwork hides the ribbons
    this.running = false; this.still = false; this.time = 0; this.prev = 0;
    this.particles = Array.from({ length: 230 }, (_, i) => this.spawn(i));
    this.sprites = [this.sprite([255, 178, 112], 0.1), this.sprite([255, 208, 150], 0.35), this.sprite([255, 240, 220], 0.7)];
    if (this.gl) this.setup();
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  setup() {
    const g = this.gl;
    const sh = (type, src) => {
      const s = g.createShader(type);
      g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    };
    const p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, VERT));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, FRAG));
    g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'p'); g.vertexAttribPointer(g.getAttribLocation(p, 'p'), 2, g.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['res', 't', 'beam', 'deep', 'mid', 'lite'].map((n) => [n, g.getUniformLocation(p, n)]));
  }

  sprite([r, g, b], core) {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const c = s.getContext('2d');
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(core, `rgba(${r},${g},${b},.82)`);
    grad.addColorStop(Math.min(0.92, core + 0.45), `rgba(${r},${g},${b},.24)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    return s;
  }

  spawn(i) {
    const big = i % 9 === 0;
    const x = Math.random();
    // Embers gather in a band that climbs toward the right, as if lifted by a breeze.
    const band = 0.86 - 0.2 * x + (Math.random() + Math.random() - 1) * 0.24;
    return {
      x, y: band, r: big ? 0.006 + Math.random() * 0.011 : 0.0012 + Math.random() * 0.0034, big,
      vx: 0.003 + Math.random() * 0.009, vy: -0.001 - Math.random() * 0.005,
      phase: Math.random() * 6.28, speed: 0.4 + Math.random() * 1.4, alpha: big ? 0.16 + Math.random() * 0.32 : 0.4 + Math.random() * 0.6, sprite: big ? 0 : 1 + (i % 2)
    };
  }

  resize() {
    const w = innerWidth; const h = innerHeight;
    this.glCanvas.width = Math.round(w * 0.6); this.glCanvas.height = Math.round(h * 0.6);
    this.dots.width = w; this.dots.height = h;
    if (!this.running) this.draw(0);
  }

  mode(name) { this.beamTo = name === 'welcome' ? 1 : 0; this.wake(); }
  setTheme(name) { this.themeTo = THEMES[name] || THEMES.cobalt; this.wake(); }
  cover(on) { this.covered = on; this.wake(); }

  start() { if (!this.running) { this.running = true; this.prev = performance.now(); requestAnimationFrame((n) => this.frame(n)); } }
  stop() { this.running = false; }
  setStill(on) { this.still = on; this.wake(); }
  wake() { if (this.still) { this.beam = this.beamTo; this.theme = this.themeTo.map((c) => [...c]); this.draw(0); } }

  frame(now) {
    if (!this.running) return;
    const passed = Math.min(1, (now - this.prev) / 1000);
    this.prev = now;
    if (!this.still) this.draw(Math.min(0.05, passed), passed);
    requestAnimationFrame((n) => this.frame(n));
  }

  /** dt moves the scene; `fade` is real time, so colour changes finish on time even at a low frame rate. */
  draw(dt, fade = dt) {
    this.time += dt;
    this.beam += (this.beamTo - this.beam) * Math.min(1, fade * 2.6);
    this.theme.forEach((c, i) => c.forEach((v, j) => { c[j] = v + (this.themeTo[i][j] - v) * Math.min(1, fade * 2.6); }));
    if (this.gl && !this.covered) {
      const g = this.gl; const u = this.u;
      g.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      g.uniform2f(u.res, this.glCanvas.width, this.glCanvas.height);
      g.uniform1f(u.t, this.time); g.uniform1f(u.beam, this.beam);
      g.uniform3fv(u.deep, this.theme[0]); g.uniform3fv(u.mid, this.theme[1]); g.uniform3fv(u.lite, this.theme[2]);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    const c = this.c; const W = this.dots.width; const H = this.dots.height;
    if (this.covered && this.wiped) return; // hidden behind artwork: nothing to draw
    c.clearRect(0, 0, W, H);
    this.wiped = this.covered;
    if (this.covered) return;
    c.globalCompositeOperation = 'lighter';
    const strength = 0.22 + 0.78 * this.beam;
    this.particles.forEach((p, i) => {
      p.x += p.vx * dt; p.y += (p.vy + Math.sin(this.time * 0.6 + p.phase) * 0.004) * dt;
      if (p.x > 1.03 || p.y < -0.03) Object.assign(p, this.spawn(i), { x: -0.02 });
      const tw = p.big ? 0.85 + 0.15 * Math.sin(this.time * p.speed + p.phase) : 0.5 + 0.5 * Math.sin(this.time * p.speed * 1.8 + p.phase);
      const r = p.r * W;
      c.globalAlpha = p.alpha * tw * strength;
      c.drawImage(this.sprites[p.sprite], p.x * W - r, p.y * H - r, r * 2, r * 2);
    });
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
}
