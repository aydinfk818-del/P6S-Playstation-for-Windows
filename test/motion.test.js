'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const spring = import('../src/ui/js/spring.js');

const play = (s, fps, seconds) => { const xs = []; for (let i = 0; i < fps * seconds; i++) { s.step(1 / fps); xs.push(s.x); } return xs; };

test('spring: arrives without overshooting, and the same way at any frame rate', async () => {
  const { Spring } = await spring;
  const at = [40, 80, 160].map((fps) => { const s = new Spring(0, { rest: 0.0004 }); s.to = 1; return play(s, fps, 0.2).at(-1); });
  assert.ok(Math.max(...at) - Math.min(...at) < 1e-9, at.join());
  const s = new Spring(0, { rest: 0.0004 }); s.to = 1;
  const xs = play(s, 144, 1);
  assert.ok(xs.every((x, i) => x <= 1 && x >= (xs[i - 1] ?? 0)));
  assert.ok(s.still && s.x === 1);
});

test('spring: a new target mid-flight keeps the speed instead of jolting', async () => {
  const { Spring } = await spring;
  const s = new Spring(0, { rest: 0.0004 }); s.to = 1;
  play(s, 144, 0.09);
  const before = s.v; s.to = 2; s.step(1 / 144);
  assert.ok(before > 0 && s.v > before * 0.95);
});

test('home tiles: never touch while sliding, and the highlighted one stays put', async () => {
  const { tileSpot, TILE } = await spring;
  for (let f = 0; f < 5; f += 0.03) {
    for (let i = 0; i < 6; i++) {
      const a = tileSpot(i - f); const b = tileSpot(i + 1 - f);
      assert.ok(b.x - (a.x + a.scale * TILE.big) > 0.85, `gap at ${f}, tile ${i}`);
    }
  }
  assert.deepEqual(tileSpot(0), { x: TILE.left, scale: 1 });
});

test('scrolling: moves only as far as needed and stays inside the list', async () => {
  const { scrollFor } = await spring;
  const list = { height: 100, view: 500, max: 1500, before: 20, after: 40 };
  assert.equal(scrollFor({ ...list, top: 200, at: 0 }), 0);
  assert.equal(scrollFor({ ...list, top: 450, at: 0 }), 90);
  assert.equal(scrollFor({ ...list, top: 300, at: 400 }), 280);
  assert.equal(scrollFor({ ...list, top: 0, at: 400 }), 0);
  assert.equal(scrollFor({ ...list, top: 1900, at: 400 }), 1500);
});
