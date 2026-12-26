// Every drawn asset: interface icons, controller button glyphs, the logo and avatars.
const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const F = (d) => `<svg viewBox="0 0 24 24" fill="currentColor">${d}</svg>`;

export const icons = {
  search: S('<circle cx="10.2" cy="10.2" r="6.2"/><path d="m15 15 6 6"/>', 'style="stroke-width:2.6"'),
  settings: F('<path fill-rule="evenodd" d="M10.2 2h3.6l.5 2.7c.6.2 1.2.5 1.700.9l2.600-1 1.800 3.100-2.100 1.700a7 7 0 0 1 0 2l2.100 1.800-1.800 3.100-2.600-1c-.5.4-1.100.7-1.700.9L13.800 22h-3.600l-.5-2.800a7 7 0 0 1-1.700-.9l-2.600 1-1.800-3.100 2.100-1.800a7 7 0 0 1 0-2L3.600 7.700l1.800-3.100 2.600 1c.5-.4 1.100-.7 1.700-.9L10.200 2ZM12 8.600a3.400 3.400 0 1 0 0 6.800 3.400 3.400 0 0 0 0-6.800Z"/>'),
  power: S('<path d="M12 3v8.500"/><path d="M7.200 6.200a8 8 0 1 0 9.600 0"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>', 'style="stroke-width:2.600;stroke-linecap:butt"'),
  bag: S('<rect x="4" y="4" width="16" height="16.500" rx="2.500"/><path d="M8.500 8.500c.4 2.200 1.700 3.400 3.500 3.400s3.100-1.200 3.500-3.400"/>'),
  library: F('<path d="M2 3h4.400v4.400H2zM7.800 3h4.400v4.400H7.800zM13.600 3H18v4.400h-4.400zM2 8.800h4.400v4.400H2zM7.800 8.800h4.400v2.400c-1.200.4-2 1-2.400 2H7.800zM2 14.600h4.400V19H2zM13 12.400c-1.700 0-2.500.9-3 2.700l-.9 3.700c-.4 1.800 1.500 2.900 2.700 1.500l1.200-1.500h5l1.200 1.500c1.200 1.400 3.100.3 2.700-1.500l-.9-3.700c-.5-1.800-1.300-2.700-3-2.700-.8 0-1 .5-1.500.5h-2c-.5 0-.7-.5-1.500-.5Z"/>'),
  heart: S('<path d="M12 20s-7.500-4.600-7.500-10.200A4.100 4.100 0 0 1 12 7.400a4.100 4.100 0 0 1 7.500 2.400C19.500 15.400 12 20 12 20Z"/>'),
  heartOn: F('<path d="M12 20.600S3.700 15.700 3.700 9.700A4.800 4.800 0 0 1 12 6.300a4.800 4.800 0 0 1 8.300 3.400c0 6-8.300 10.900-8.300 10.900Z"/>'),
  clock: F('<path fill-rule="evenodd" d="M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19Zm1.100 4.300v4.700l3.500 2.100-1.100 1.800-4.500-2.700V6.800h2.100Z"/>'),
  calendar: S('<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 2.800V7M16 2.800V7"/>'),
  drive: S('<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M3 14h18M7 16.500h.01M10.500 16.500h.01"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.01"/>'),
  news: S('<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M7 8.500h5v4H7zM15 8.500h2.500M15 12h2.500M7 16h10.500"/>'),
  pad: F('<path d="M7.200 5.500C4.700 5.500 3.500 7 2.700 10l-1.100 4.700c-.7 3.200 2.300 4.900 4.300 2.700l2-2.400h8.200l2 2.400c2 2.200 5 .5 4.300-2.700L21.300 10c-.8-3-2-4.500-4.500-4.500-1.200 0-1.500.8-2.300.8h-5c-.8 0-1.100-.8-2.300-.8Z"/>'),
  user: S('<circle cx="12" cy="8" r="4.200"/><path d="M4 20.500c.8-4.200 4-6.300 8-6.300s7.200 2.100 8 6.300"/>'),
  music: S('<path d="M9 18V5.500l11-2V16"/><circle cx="6.500" cy="18" r="2.600"/><circle cx="17.500" cy="16" r="2.600"/>'),
  play: F('<path d="M7 4.200v15.600c0 .8.900 1.300 1.600.8l12-7.800c.6-.4.6-1.200 0-1.600l-12-7.800c-.7-.5-1.600 0-1.600.8Z"/>'),
  playPause: F('<path d="M3 5v14l9-7zM14 5h2.800v14H14zM18.700 5h2.800v14h-2.800z"/>'),
  next: F('<path d="M5 5v14l10-7zM16.500 5h2.700v14h-2.700z"/>'),
  previous: F('<path d="M19 5v14L9 12zM4.800 5h2.700v14H4.800z"/>'),
  volume: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.300a8 8 0 0 1 0 11.400"/>'),
  volumeDown: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" fill="currentColor"/><path d="M15.500 12h5"/>'),
  volumeUp: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" fill="currentColor"/><path d="M15.500 12h5M18 9.500v5"/>'),
  mute: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4Z" fill="currentColor"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>'),
  home: F('<path d="M12 3 2.500 11h2.700v9h5.300v-6h3v6h5.300v-9h2.700z"/>'),
  folder: S('<path d="M3 7a2 2 0 0 1 2-2h4l2.200 2.500H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>'),
  up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  code: S('<path d="m5 7 5 5-5 5M12.500 17.500H19"/>'),
  text: S('<path d="M5 8V5.500h14V8M12 5.500v13M9 18.500h6"/>'),
  logo: S('<rect x="3" y="4.500" width="18" height="15" rx="2.500"/><path d="M6.500 12.500h7M6.500 16h11"/>'),
  picture: S('<rect x="3" y="4.500" width="18" height="15" rx="2.500"/><circle cx="8.500" cy="10" r="1.600"/><path d="m4 17.500 5-4.500 3.500 3 3.500-4 4.500 5"/>'),
  close: S('<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>'),
  check: S('<path d="m5 12.500 4.500 4.500L19 7"/>', 'style="stroke-width:2.600"'),
  trash: S('<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 13h9.400l.8-13M10 11v5.500M14 11v5.500"/>'),
  edit: S('<path d="m4 20 .8-4L16 4.800a1.600 1.600 0 0 1 2.300 0l1 1a1.600 1.600 0 0 1 0 2.200L8 19.200 4 20Z"/>'),
  sort: S('<path d="M7 5v14M3.500 15.500 7 19l3.500-3.500M13 6.500h8M13 12h6M13 17.500h4"/>'),
  moon: F('<path d="M20 14.700A8.500 8.500 0 0 1 9.300 4a8.500 8.500 0 1 0 10.700 10.700Z"/>'),
  restart: S('<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4h-4"/>'),
  exit: S('<path d="M10 4H5.500A1.500 1.500 0 0 0 4 5.500v13A1.500 1.500 0 0 0 5.500 20H10M15 8l4.500 4L15 16M19 12H9"/>'),
  minimize: S('<path d="M5 18h14"/>'),
  backspace: S('<path d="M8.500 5H20a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H8.500L2.500 12l6-7ZM12 9.500l5 5M17 9.500l-5 5"/>'),
  shift: S('<path d="M12 4 4.500 12H9v7h6v-7h4.500L12 4Z"/>'),
  hide: S('<path d="M4 4l16 16M9.900 5.800A9.700 9.700 0 0 1 12 5.500c5 0 8.500 4.200 9.500 6.500-.4 1-1.300 2.400-2.700 3.700M6.300 7.500C4.300 8.800 3 10.700 2.500 12c1 2.300 4.500 6.500 9.500 6.500 1.500 0 2.800-.4 4-1"/>'),
  eye: S('<path d="M2.500 12c1-2.300 4.500-6.500 9.500-6.500s8.500 4.200 9.500 6.500c-1 2.300-4.500 6.500-9.500 6.500S3.500 14.300 2.500 12Z"/><circle cx="12" cy="12" r="2.800"/>'),
  link: S('<path d="M14 4h6v6M20 4l-9 9M17 14v4.500a1.500 1.500 0 0 1-1.500 1.500h-10A1.500 1.500 0 0 1 4 18.500v-10A1.500 1.500 0 0 1 5.500 7H10"/>'),
  screen: S('<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M8.500 20h7M12 16.500V20"/>'),
  file: S('<path d="M6 3.500h8l4.500 4.500v12.500H6z"/><path d="M14 3.500V8h4.500"/>')
};

/* The P6S wordmark: three constant-width strokes, each with one cut. */
export const logo = `<svg class="logo" viewBox="0 0 330 100" fill="none" stroke="currentColor" stroke-width="13" stroke-linejoin="round">
  <path class="l1" d="M12 94V40M12 12h50a22 22 0 0 1 22 22v4a22 22 0 0 1-22 22H30"/>
  <path class="l2" d="M196 12h-42a26 26 0 0 0-26 26v24a26 26 0 0 0 26 26h22a22 22 0 0 0 0-44h-24"/>
  <path class="l3" d="M316 12h-52a19 19 0 0 0 0 38h34a19 19 0 0 1 0 38h-56"/></svg>`;

/* ------------------------------------------------------------- Avatars -- */

const ring = (r, a, b, c, w = 5) => {
  const p = (d) => `${(50 + r * Math.cos(d * Math.PI / 180)).toFixed(1)} ${(50 + r * Math.sin(d * Math.PI / 180)).toFixed(1)}`;
  return `<path d="M${p(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p(b)}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
};
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const AV = [
  ['#303fb0', ring(33, -60, 215, '#fff') + ring(17, -230, 10, '#a9c0f5') + dot(50, 50, 5.500, '#fff')],
  ['#d6452f', '<path d="M50 18 78 70H22Z" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>' + dot(50, 54, 7, '#ffc2a8')],
  ['#0f8a77', '<path d="M22 62q14-22 28 0t28 0M22 44q14-22 28 0t28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M22 80q14-22 28 0t28 0" fill="none" stroke="#9fe6d6" stroke-width="5" stroke-linecap="round"/>'],
  ['#7a35c4', '<rect x="27" y="27" width="46" height="46" rx="8" fill="none" stroke="#fff" stroke-width="5"/><rect x="38" y="38" width="24" height="24" rx="5" transform="rotate(45 50 50)" fill="#d9b8ff"/>'],
  ['#e08a12', dot(50, 50, 15, '#fff') + Array.from({ length: 8 }, (_, i) => `<path d="M50 14v10" stroke="#fff" stroke-width="5" stroke-linecap="round" transform="rotate(${i * 45} 50 50)"/>`).join('')],
  ['#171b2b', dot(34, 36, 3, '#fff') + dot(64, 28, 2, '#fff') + dot(72, 60, 3.500, '#8fb4ff') + dot(28, 66, 2, '#8fb4ff') + '<path d="M60 40a18 18 0 1 0 6 26 20 20 0 0 1-6-26Z" fill="#f4e2b8"/>'],
  ['#c22763', '<path d="M50 76S24 60 24 42a13 13 0 0 1 26-5 13 13 0 0 1 26 5c0 18-26 34-26 34Z" fill="#fff"/>'],
  ['#1476c9', '<path d="M55 16 30 55h17l-4 29 27-41H52Z" fill="#fff"/>'],
  ['#3c7a22', '<path d="M50 80V50M50 58C30 58 26 42 26 30c16 0 24 10 24 28ZM50 48c0-16 8-24 24-24 0 14-6 24-24 24Z" fill="#cdeeb4" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'],
  ['#5a6172', '<circle cx="50" cy="50" r="28" fill="none" stroke="#fff" stroke-width="5"/>' + dot(40, 45, 4, '#fff') + dot(60, 45, 4, '#fff') + '<path d="M39 58q11 10 22 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'],
  ['#b3121f', ring(30, 20, 160, '#fff') + ring(30, 200, 340, '#ffb3b3') + dot(50, 50, 9, '#fff')],
  ['#0c6f8f', '<path d="M50 20 76 35v30L50 80 24 65V35Z" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="M50 50v30M50 50 24 35M50 50l26-15" stroke="#9fdcef" stroke-width="5" stroke-linecap="round"/>']
];
export const avatarCount = AV.length;
export const avatar = (i) => { const [bg, d] = AV[(i || 0) % AV.length]; return `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${d}</svg>`; };

/* ---------------------------------------------------- Controller glyphs -- */

const disc = (inner, fill = '#c9cbd1', ink = '#23262f') => `<svg viewBox="0 0 24 24" class="glyph"><circle cx="12" cy="12" r="11.500" fill="${fill}"/><g fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
const letter = (t, ink = '#23262f', fill = '#c9cbd1') => `<svg viewBox="0 0 24 24" class="glyph"><circle cx="12" cy="12" r="11.500" fill="${fill}"/><text x="12" y="16.700" text-anchor="middle" font-size="13.500" font-weight="700" fill="${ink}">${t}</text></svg>`;
const pill = (t) => `<svg viewBox="0 0 34 24" class="glyph wide"><rect y="2.500" width="34" height="19" rx="6" fill="#c9cbd1"/><text x="17" y="16.600" text-anchor="middle" font-size="12.500" font-weight="700" fill="#23262f">${t}</text></svg>`;
const key = (t) => `<span class="keycap">${t}</span>`;

const SETS = {
  ps: {
    south: disc('<path d="m7.800 7.800 8.400 8.400M16.200 7.800l-8.400 8.400"/>'), east: disc('<circle cx="12" cy="12" r="4.900"/>'),
    west: disc('<rect x="7.700" y="7.700" width="8.600" height="8.600"/>'), north: disc('<path d="M12 6.300 17.300 15.500H6.700Z"/>'),
    start: '<svg viewBox="0 0 24 24" class="glyph"><rect x="1" y="3" width="22" height="18" rx="5" fill="#c9cbd1"/><path d="M6 8.500h12M6 12h12M6 15.500h12" stroke="#23262f" stroke-width="1.900"/></svg>',
    select: '<svg viewBox="0 0 24 24" class="glyph"><rect x="6" y="2" width="12" height="20" rx="5" fill="#c9cbd1"/><path d="M12 6.500v5M9.200 8l.9 3.500M14.800 8l-.9 3.500" stroke="#23262f" stroke-width="1.700" stroke-linecap="round"/></svg>',
    l1: pill('L1'), r1: pill('R1'), l2: pill('L2'), r2: pill('R2'), guide: pill('PS'), l3: pill('L3'), r3: pill('R3')
  },
  xbox: {
    south: letter('A', '#fff', '#2f8f3a'), east: letter('B', '#fff', '#c4342d'), west: letter('X', '#fff', '#2a63c4'), north: letter('Y', '#23262f', '#e7b52c'),
    start: disc('<path d="M7.500 8.500h9M7.500 12h9M7.500 15.500h9"/>'), select: disc('<rect x="6.800" y="7" width="7" height="6.500"/><path d="M10 16.800h7.200v-6.500"/>'),
    l1: pill('LB'), r1: pill('RB'), l2: pill('LT'), r2: pill('RT'), guide: letter('✕'), l3: pill('LS'), r3: pill('RS')
  },
  nintendo: {
    south: letter('B'), east: letter('A'), west: letter('Y'), north: letter('X'),
    start: disc('<path d="M12 7v10M7 12h10"/>'), select: disc('<path d="M7 12h10"/>'),
    l1: pill('L'), r1: pill('R'), l2: pill('ZL'), r2: pill('ZR'), guide: disc('<path d="M6.500 12.200 12 7.500l5.500 4.700M8.500 11.500V16h7v-4.500"/>'), l3: pill('LS'), r3: pill('RS')
  }
};
const KEYS = { confirm: 'Enter', back: 'Esc', west: 'X', north: 'F', start: 'Tab', select: 'F1', l1: 'Q', r1: 'E' };

/** Glyph for an action, drawn for whatever the player is holding. */
export function glyph(action, input) {
  if (input.keyboard && input.settings().glyphs === 'auto') return key(KEYS[action] || action);
  const style = input.style;
  const ok = input.confirmButton(style);
  const button = action === 'confirm' ? ok : action === 'back' ? (ok === 'south' ? 'east' : 'south') : action;
  return SETS[style][button] || '';
}
export const rawGlyph = (button, brand) => SETS[brand][button] || key(button);
