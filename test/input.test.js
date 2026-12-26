'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const pad = (o = {}) => ({ mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...o });
const down = (p, ...i) => { i.forEach((n) => { p.buttons[n] = { pressed: true, value: 1 }; }); return p; };
const on = (s) => Object.keys(s).filter((k) => s[k]).sort();

test('recognises each controller family', async () => {
  const { identify } = await import('../src/ui/js/input.js');
  const std = (n, v, p) => `${n} (STANDARD GAMEPAD Vendor: ${v} Product: ${p})`;
  const cases = [
    [std('Wireless Controller', '054c', '09cc'), 'ps', 'DualShock 4'], [std('DualSense Wireless Controller', '054c', '0ce6'), 'ps', 'DualSense'], [std('DualSense Edge Wireless Controller', '054c', '0df2'), 'ps', 'DualSense Edge'],
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox', 'Xbox Controller'], [std('Xbox Wireless Controller', '045e', '0b13'), 'xbox', 'Xbox Controller'],
    [std('Pro Controller', '057e', '2009'), 'nintendo', 'Switch Pro Controller'], [std('Joy-Con L+R', '057e', '200e'), 'nintendo', 'Joy-Con pair'], [std('Joy-Con (L)', '057e', '2006'), 'nintendo', 'Joy-Con (L)'],
    ['USB Gamepad  (Vendor: 0079 Product: 0011)', 'xbox', 'USB Gamepad']
  ];
  for (const [id, brand, name] of cases) { const r = identify(id); assert.deepEqual([r.brand, r.name], [brand, name], id); }
});

test('reads buttons, stick and triggers on a standard pad', async () => {
  const { readPad } = await import('../src/ui/js/input.js');
  assert.deepEqual(on(readPad(down(pad(), 0, 9, 16))), ['guide', 'south', 'start']);
  assert.deepEqual(on(readPad(pad({ axes: [0.9, 0.2, 0, 0] }))), ['right']);
  assert.deepEqual(on(readPad(pad({ axes: [0.45, 0, 0, 0] }))), [], 'a small nudge is ignored');
  assert.deepEqual(on(readPad(pad({ axes: [0.45, 0, 0, 0] }), null, { right: true })), ['right'], 'but keeps a held direction');
  const t = pad(); t.buttons[6] = { pressed: false, value: 0.8 };
  assert.deepEqual(on(readPad(t)), ['l2']);
});

test('reads an unusual pad: guessed layout, dial d-pad and a saved layout', async () => {
  const { readPad } = await import('../src/ui/js/input.js');
  const odd = (hat, ...b) => down(pad({ mapping: '', axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, hat] }), ...b);
  assert.deepEqual(on(readPad(odd(3.286))), []);
  assert.deepEqual(on(readPad(odd(-1, 1))), ['south', 'up']);
  assert.deepEqual(on(readPad(odd(0.143))), ['down']);
  assert.deepEqual(on(readPad(odd(-0.714))), ['right', 'up']);
  const map = { south: { b: 5 }, up: { a: 9, v: -1 }, l2: { a: 4, d: 1 } };
  const p = odd(-1, 5); p.axes[4] = 1;
  assert.deepEqual(on(readPad(p, map)), ['l2', 'south', 'up']);
});
