import { app, h, go, aim, icon, face, time, call, tryCall, me, isHidden, isFav, tileArt, mediaArt, SOURCE, duration, when, gigabytes, hints } from '../core.js';
import { menu } from '../dialogs.js';
import { addGame } from '../add.js';
import { playGame, gameMenu, readNews } from '../actions.js';
import { userMenu } from './users.js';
import { play } from '../sound.js';
import { Spring, TILE, tileSpot } from '../spring.js';
import { animate, everyFrame, nudge, press, ring, rem } from '../motion.js';

const MAX_TILES = 14;
const ZONES = ['top', 'tiles', 'actions', 'cards', 'news'];
const TOP = 12.6; const PAGE = 67; const CARD = 54.4; // rem

const LABEL = { stores: 'Stores', library: 'Game Library', add: 'Add a game' };
const PICTURE = { stores: 'bag', library: 'library', add: 'plus' };
/** Newest first; a game you just added counts as fresh too. */
const fresh = (g) => Math.max(g.lastPlayed, g.added);

export class Home {
  constructor() {
    const q = (n) => () => { play('select'); go(n); };
    this.tabs = ['games', 'media'].map((t) => h('button.tab', { act: () => this.setTab(t), 'data-tab': t }, t === 'games' ? 'Games' : 'Media'));
    this.avatar = h('button.top-face', { act: () => this.profile(), 'aria-label': 'Profile' });
    this.tops = [...this.tabs, h('button.top-icon', { act: q('search'), 'aria-label': 'Search' }, icon('search')), h('button.top-icon', { act: q('settings'), 'aria-label': 'Settings' }, icon('settings')), this.avatar];
    this.clock = h('span.clock');
    this.row = h('div.tiles');
    this.label = h('div.tile-label');
    this.hub = h('div.hub');
    this.pill = h('div.pill');
    this.content = h('div.hub-in'); this.actRow = h('div.acts');
    this.hub.append(this.content, this.actRow);
    this.cards = h('div.cards'); this.news = h('div.cards'); this.newsHead = h('h3.cards-head', null, 'Latest news');
    this.stage = h('div.stage'); this.bgSrc = null;
    this.el = h('section.screen.home', null,
      this.bg = h('div.bg', null, this.stage, h('div.shade')),
      h('div.topbar', null, this.tabs, h('span.gap'), this.tops.slice(2), this.clock),
      this.page = h('div.page', null, h('div.row-wrap', null, this.row, this.label), this.hub, this.pill, this.below = h('div.below', null, this.cards, this.newsHead, this.news)));
    this.spring = { row: new Spring(1, { speed: 19, rest: 0.0004 }), page: new Spring(0, { speed: 15, rest: 0.0004 }), cards: new Spring(0, { speed: 17 }), news: new Spring(0, { speed: 17 }) };
    this.tiles = [];
    // The highlight stays put on the row while the tiles slide under it.
    this.slot = { key: 'slot', corner: 0, gap: 0, rect: () => ({ x: TILE.left * rem, y: (TOP - PAGE * this.spring.page.x) * rem, width: TILE.big * rem, height: TILE.big * rem }) };
    this.tab = 'games';
    this.at = { games: null, media: null }; // focused tile per tab
    this.zone = 'tiles'; this.index = { top: 0, actions: 0, cards: 0, news: 0 };
    this.nodes = new Map();
  }

  /* ----------------------------------------------------------- Movement */

  animate() {
    everyFrame((dt) => {
      const { row, page, cards, news } = this.spring;
      if (row.step(dt) || this.moved) {
        this.moved = false;
        this.tiles.forEach((n, i) => { const s = tileSpot(i - row.x); n._box.style.transform = `translate3d(${s.x.toFixed(3)}rem, 0, 0) scale(${s.scale.toFixed(4)})`; });
      }
      if (page.step(dt)) this.page.style.transform = `translate3d(0, ${(-PAGE * page.x).toFixed(3)}rem, 0)`;
      if (cards.step(dt)) this.cards.style.transform = `translate3d(${cards.x.toFixed(3)}rem, 0, 0)`;
      if (news.step(dt)) this.news.style.transform = `translate3d(${news.x.toFixed(3)}rem, 0, 0)`;
    });
  }
  /** What the highlight should sit on. */
  aim() {
    if (this.zone !== 'tiles') return this.group(this.zone)[this.index[this.zone]];
    this.slot.corner = 2.1 * rem; this.slot.gap = 0.3 * rem;
    return this.slot;
  }

  /* ------------------------------------------------------------ Content */

  items() {
    if (this.tab === 'media') return app.state.media.map((m) => ({ key: `m:${m.id}`, type: 'media', m }));
    const games = app.state.games.filter((g) => !isHidden(g.id)).sort((a, b) => fresh(b) - fresh(a) || a.name.localeCompare(b.name)).slice(0, MAX_TILES);
    return [{ key: 'stores', type: 'stores' }, ...games.map((g) => ({ key: g.id, type: 'game', g })), { key: 'library', type: 'library' }, { key: 'add', type: 'add' }];
  }
  get list() { return this.cache; }
  get pos() { const i = this.list.findIndex((x) => x.key === this.at[this.tab]); return i < 0 ? Math.min(this.tab === 'games' ? 1 : 0, this.list.length - 1) : i; }
  get cur() { return this.list[this.pos]; }

  enter({ fresh } = {}) {
    app.backdrop.mode('home');
    if (fresh) { this.tab = 'games'; this.at = { games: null, media: null }; }
    this.zone = 'tiles';
    this.hubKey = null; this.dir = 0;
    this.spring.page.jump(0); this.page.style.transform = 'none';
    this.refresh();
    this.spring.row.jump(this.pos); this.moved = true; nudge();
    if (fresh) this.arrive(90);
  }
  /** Tiles come in one after another. */
  arrive(delay = 0, from = 1) {
    this.tiles.forEach((n, i) => {
      const far = Math.abs(i - this.pos);
      if (far < 15) animate(n.firstElementChild, [{ opacity: 0, transform: `translate3d(${from * 5}rem, 0, 0) scale(.9)` }, { opacity: 1, transform: 'none' }], { duration: 520, delay: delay + far * 26 });
    });
  }
  leave() { app.backdrop.cover(false); }

  refresh() {
    this.cache = this.items();
    this.clock.textContent = time();
    this.tabs.forEach((t) => t.classList.toggle('on', t.dataset.tab === this.tab));
    const fsig = JSON.stringify(me());
    if (this.fsig !== fsig) { this.fsig = fsig; this.avatar.replaceChildren(face(me()), h('i.online')); }
    this.drawTiles();
    this.update();
  }

  drawTiles() {
    const used = new Set();
    const order = this.list.map((it) => {
      const running = it.g && app.state.running[it.g.id]?.state;
      const sig = JSON.stringify(it.g ? [it.g.name, it.g.tile, it.g.cover, it.g.icon, running] : it.m || it.type);
      let n = this.nodes.get(it.key);
      if (!n || n._sig !== sig) {
        const art = it.type === 'game' ? tileArt(it.g) : it.type === 'media' ? mediaArt(it.m) : h(`span.art.${it.type}`, null, icon(PICTURE[it.type]));
        const fresh = h('button.tile', { 'data-f': 'click', 'data-key': it.key, 'aria-label': it.g?.name || it.m?.name || LABEL[it.type] }, art, running === 'running' && h('i.live'));
        fresh._sig = sig;
        // The plain box is what moves: browsers restyle a bare div about ten times faster than a button.
        fresh._box = n?._box || h('div.slot');
        fresh._box.replaceChildren(fresh);
        this.nodes.set(it.key, fresh);
        n = fresh;
      }
      used.add(it.key);
      return n;
    });
    if (order.some((n, i) => this.row.children[i] !== n._box) || this.row.children.length !== order.length) { this.row.replaceChildren(...order.map((n) => n._box)); this.moved = true; }
    this.tiles = order;
    for (const k of this.nodes.keys()) if (!used.has(k)) this.nodes.delete(k);
  }

  /** Applies the current highlight and label. While moving, the rest waits until you settle on a tile. */
  update({ move } = {}) {
    const it = this.cur;
    if (!it) return;
    this.at[this.tab] ??= it.key;
    const i = this.pos;
    if (move) this.spring.row.to = i; else if (this.spring.row.to !== i) { this.spring.row.jump(i); this.moved = true; }
    this.tiles.forEach((n, j) => n.classList.toggle('focus', j === i && this.zone === 'tiles'));
    const name = it.g?.name || it.m?.name || LABEL[it.type];
    const badge = it.g ? SOURCE[it.g.source] : it.m ? (it.m.web ? 'Web' : 'App') : null;
    const lsig = name + badge + (it.g && isFav(it.g.id));
    if (this.lsig !== lsig) {
      this.lsig = lsig;
      this.label.replaceChildren(...[h('span', null, name), badge && h('b.badge', null, badge), it.g && isFav(it.g.id) && icon('heartOn', 'fav')].filter(Boolean));
      animate(this.label, [{ opacity: 0, transform: `translate3d(${(this.dir || -1) * 1.8}rem, 0, 0)` }, { opacity: 1, transform: 'none' }], { duration: 320 });
    }
    clearTimeout(this.settle);
    this.settle = null;
    if (move && it.key !== this.hubFor) { this.el.classList.add('away'); this.settle = setTimeout(() => this.land(), 105); } else this.land();
    this.mark();
    nudge();
  }
  /** Shows everything about the current tile. */
  land() {
    clearTimeout(this.settle);
    this.settle = null;
    const it = this.cur;
    this.el.classList.remove('away');
    this.drawHub(it);
    this.setHero(it.g?.hero || null, it);
    this.mark();
    hints();
    for (const n of [1, -1, 2]) { const g = this.list[this.pos + n]?.g; warm(g?.logo); warm(g?.hero); }
  }

  drawHub(it) {
    const run = it.g && app.state.running[it.g.id];
    const sig = JSON.stringify([it.key, it.g && { ...it.g, running: run?.state }, it.m, it.type === 'stores' && app.state.stores, it.type === 'library' && app.state.games.length]);
    if (this.hubKey === sig) return;
    const same = this.hubFor === it.key;
    this.hubKey = sig; this.hubFor = it.key;
    let head; let text; let main; let more;
    if (it.g) {
      const g = it.g;
      head = g.logo ? h('img.logo-art', { src: g.logo, alt: g.name }) : h('h1', null, g.name);
      text = g.wish ? `Not installed on this PC yet. ${g.description || ''}` : g.description;
      main = [g.wish ? 'Get it on Steam' : run?.state === 'running' ? 'Resume' : run?.state === 'starting' ? 'Starting…' : 'Play Game', () => playGame(g.id)];
      more = (el) => gameMenu(g.id, el);
    } else if (it.m) {
      head = h('h1', null, it.m.name);
      text = it.m.web ? 'Opens full screen in your web browser.' : 'Opens the app on this PC.';
      main = ['Open', () => { play('launch'); tryCall('openMedia', it.m.id); }];
    } else if (it.type === 'stores') {
      head = h('h1', null, 'Stores');
      text = app.state.stores.length ? `${app.state.stores.map((s) => s.name).join(', ')}` : 'No game stores were found on this PC.';
      main = app.state.stores.length ? ['Choose a store', (el) => this.stores(el)] : null;
    } else if (it.type === 'add') {
      head = h('h1', null, 'Add a game');
      text = 'Pick anything on this PC, or look up a Steam game you want.';
      main = ['Add a game', () => this.add()];
    } else {
      const n = app.state.games.length;
      head = h('h1', null, 'Game Library');
      text = n ? `${n} ${n === 1 ? 'game' : 'games'}` : app.state.scanning ? 'Looking for games on this PC…' : 'No games found yet. Add any program or shortcut yourself.';
      main = n ? ['Open library', () => { play('select'); go('library'); }] : ['Add a game', () => this.add()];
    }
    this.do = { main: main?.[1], more };
    const look = `${main?.[0]}|${!!more}`;
    if (this.look !== look) { // the buttons are kept from game to game, so they hold still
      this.look = look;
      this.acts = [main && h('button.btn.play', { act: (el) => this.do.main(el) }, main[0]), more && h('button.round.more', { act: (el) => this.do.more(el), 'aria-label': 'More options' }, h('i.dots3'))].filter(Boolean);
      this.actRow.replaceChildren(...this.acts);
    }
    const line = text && h('p.desc', null, text);
    this.content.replaceChildren(...[head, line].filter(Boolean));
    if (!same) [head, line, this.below].forEach((n, i) => n && animate(n, [{ opacity: 0, transform: `translate3d(${this.dir * 2}rem, ${this.dir ? 0 : 1.4}rem, 0)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 45 }));
    const secs = it.g?.playtime;
    this.pill.classList.toggle('on', !!secs);
    if (secs) this.pill.replaceChildren(icon('clock'), duration(secs));
    this.drawCards(it, run);
  }

  drawCards(it, run) {
    const cards = [];
    const add = (cls, ic, title, big, sub, act) => cards.push(h(`button.card${cls}`, { act: act || (() => play('edge')) }, h('span.card-top', null, icon(ic), title), h('b', null, big), sub && h('span.card-sub', null, sub)));
    if (it.g) {
      const g = it.g;
      if (run?.state === 'running') add('.now', 'play', 'Playing now', `Since ${time(new Date(run.since))}`, 'Select to go back to the game', () => playGame(g.id));
      if (!g.wish) add('', 'clock', 'Time played', g.playtime ? duration(g.playtime) : 'None yet', g.lastSession ? `Last session ${duration(g.lastSession)}` : g.playtime ? `Counted by ${SOURCE[g.source]}` : 'P6S counts from your first session');
      if (!g.wish) add('', 'calendar', 'Last played', when(g.lastPlayed), g.lastPlayed ? new Date(g.lastPlayed).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Start it to change that');
      if (g.developer || g.released) add('', 'info', 'About', g.developer || g.name, [g.genres?.join(', '), g.released].filter(Boolean).join(' · '));
      if (g.size || g.dir) add('', 'drive', 'Storage', g.size ? gigabytes(g.size) : 'Installed', g.dir ? `On drive ${g.dir.slice(0, 2)}. Select to open the folder` : '', g.dir && (() => { play('select'); tryCall('openFolder', g.id); }));
    } else if (it.type === 'stores') {
      app.state.stores.forEach((s) => add('', 'bag', 'Store', s.name, s.blurb || 'Opens its own window', () => this.openStore(s)));
    }
    this.cards.replaceChildren(...cards);
    this.index.cards = Math.min(this.index.cards, Math.max(0, cards.length - 1));
    if (this.newsFor !== it.key) { this.newsFor = it.key; this.setNews([]); this.index.cards = 0; clearTimeout(this.newsTimer); if (it.g?.news) this.newsTimer = setTimeout(() => this.loadNews(it.g.id), 450); }
  }

  async loadNews(id) {
    const items = await call('news', id).catch(() => []);
    if (this.cur?.g?.id === id) this.setNews(items);
  }
  setNews(items) {
    this.newsHead.hidden = !items.length;
    this.spring.news.jump(0); this.news.style.transform = 'none';
    this.news.replaceChildren(...items.map((n) => h('button.card.story', { act: () => readNews(n) }, n.image && h('img', { src: n.image, alt: '', loading: 'lazy' }), h('span.card-sub', null, when(n.date)), h('b', null, n.title))));
    this.index.news = 0;
    if (items.length) animate(this.news, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
    if (this.zone === 'news' && !items.length) this.zone = 'cards';
  }

  /** Lays the new artwork over the old and fades it in, so the picture never dips to black. */
  async setHero(src, it) {
    this.el.style.setProperty('--tint', it.m?.color || 'transparent');
    if (src === this.bgSrc) return;
    this.bgSrc = src;
    this.bg.classList.toggle('has', !!src);
    if (!src) {
      app.backdrop.cover(false);
      for (const n of this.stage.children) n.animate([{ opacity: getComputedStyle(n).opacity }, { opacity: 0 }], { duration: 380, fill: 'forwards' }).finished.then(() => n.remove(), () => {});
      return;
    }
    const img = h('img.hero', { src, alt: '' });
    try { await img.decode(); } catch { return; }
    if (this.bgSrc !== src) return;
    this.stage.append(img);
    animate(img, [{ transform: `translate3d(${this.dir * 2.6}rem, 0, 0) scale(1.05)` }, { transform: 'none' }], { duration: 1300 });
    await animate(img, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' }).finished.catch(() => {});
    if (!img.isConnected) return;
    while (img.previousElementSibling) img.previousElementSibling.remove();
    if (this.bgSrc === src && this.el.classList.contains('in')) app.backdrop.cover(true);
  }

  /* --------------------------------------------------------- Highlight */

  group(zone) { return { top: this.tops, actions: this.acts || [], cards: [...this.cards.children], news: [...this.news.children] }[zone] || []; }

  mark() {
    this.el.querySelectorAll('.topbar .focus, .acts .focus, .below .focus').forEach((n) => n.classList.remove('focus'));
    this.el.dataset.zone = this.zone;
    if (this.zone !== 'tiles') {
      const g = this.group(this.zone);
      this.index[this.zone] = Math.min(this.index[this.zone], Math.max(0, g.length - 1));
      g[this.index[this.zone]]?.classList.add('focus');
    }
    this.spring.page.to = this.zone === 'cards' || this.zone === 'news' ? 1 : 0;
    for (const [zone, box] of [['cards', this.cards], ['news', this.news]]) {
      const max = Math.max(0, box.children.length - 3);
      this.spring[zone].to = -Math.min(max, Math.max(0, this.index[zone] - 1)) * CARD;
    }
    aim();
    nudge();
  }

  setTab(t) {
    if (t === this.tab) return;
    this.tab = t;
    this.zone = this.zone === 'top' ? 'top' : 'tiles';
    if (this.zone === 'top') this.index.top = this.tab === 'games' ? 0 : 1;
    this.dir = t === 'media' ? 1 : -1;
    play('tab', { pan: this.dir * 0.2 });
    this.refresh();
    this.arrive(0, this.dir);
  }

  hints() {
    const it = this.cur;
    if (this.zone === 'tiles' && it?.g) return [['west', 'Add a game'], ['north', 'Search'], ['start', 'Options'], ['confirm', it.g.wish ? 'Get' : app.state.running[it.g.id]?.state === 'running' ? 'Resume' : 'Play']];
    return [['west', 'Add a game'], ['north', 'Search'], ['confirm', 'Select']];
  }

  on(a, ev) {
    if (a === 'l1' || a === 'r1') { this.setTab(a === 'l1' ? 'games' : 'media'); return; }
    if (a === 'north') { play('select'); go('search'); return; }
    if (a === 'west') { this.add(); return; }
    if (a === 'start') { this.flush(); if (this.cur?.g) gameMenu(this.cur.g.id, this.zone === 'tiles' ? this.tiles[this.pos] : this.acts.at(-1)); return; }
    if (a === 'back') {
      if (this.zone !== 'tiles') { this.zone = 'tiles'; play('back'); this.update(); }
      return;
    }
    if (a === 'confirm') { this.confirm(); return; }
    if (a === 'left' || a === 'right') this.sideways(a === 'right' ? 1 : -1, ev);
    if (a === 'up' || a === 'down') this.vertical(a === 'down' ? 1 : -1, ev);
  }
  sideways(d, ev) {
    if (this.zone === 'tiles') {
      const n = this.pos + d;
      if (n < 0 || n >= this.list.length) { if (!ev.repeat) { play('edge'); this.spring.row.v += d * 4.5; nudge(); } return; }
      this.at[this.tab] = this.list[n].key;
      this.dir = d;
      play('move', { pan: d * 0.22, soft: ev.repeat });
      app.input.rumble('tick');
      this.update({ move: true });
      return;
    }
    const n = this.index[this.zone] + d;
    if (n < 0 || n >= this.group(this.zone).length) { if (!ev.repeat) { play('edge'); ring.bump(d > 0 ? 'right' : 'left'); } return; }
    this.index[this.zone] = n;
    play('move', { pan: d * 0.22, soft: ev.repeat });
    this.mark();
  }
  vertical(d, ev) {
    this.flush();
    let z = ZONES.indexOf(this.zone);
    do { z += d; } while (ZONES[z] && ZONES[z] !== 'tiles' && !this.group(ZONES[z]).length);
    if (!ZONES[z]) { if (!ev.repeat) { play('edge'); ring.bump(d > 0 ? 'down' : 'up'); } return; }
    this.zone = ZONES[z];
    if (this.zone === 'top') this.index.top = this.tab === 'games' ? 0 : 1;
    if (this.zone === 'actions') this.index.actions = 0;
    play('move');
    this.update();
  }
  confirm() {
    this.flush();
    if (this.zone !== 'tiles') { const el = this.group(this.zone)[this.index[this.zone]]; press(el); el?._act?.(el); return; }
    const el = this.acts?.[0];
    press(this.tiles[this.pos]);
    el?._act?.(this.cur.type === 'stores' ? this.tiles[this.pos] : el);
  }
  /** Finishes a move at once, so a quick press acts on the tile you are on. */
  flush() { if (this.settle) this.land(); }
  /** Opens "Add a game", then moves to whatever was added. */
  add() {
    play('select');
    addGame((id) => { this.tab = 'games'; this.at.games = id; this.zone = 'tiles'; this.dir = 0; this.refresh(); });
  }

  /* -------------------------------------------------------------- Mouse */

  pick(el) { if (el.dataset.key) { const was = this.pos; this.at[this.tab] = el.dataset.key; this.zone = 'tiles'; this.dir = Math.sign(this.pos - was); this.update({ move: true }); } }
  click(el) {
    if (el.dataset.key) {
      if (el.dataset.key === this.cur.key) this.confirm(); else { play('move'); this.pick(el); }
    } else {
      for (const z of ['top', 'actions', 'cards', 'news']) {
        const i = this.group(z).indexOf(el);
        if (i >= 0) { this.zone = z; this.index[z] = i; this.mark(); press(el); el._act?.(el); }
      }
    }
    hints();
    return true;
  }
  wheel(d) { if (this.zone === 'tiles') this.sideways(d, { repeat: true }); else this.vertical(d, { repeat: true }); }

  profile() {
    const p = me();
    play('select');
    menu([
      { label: 'Switch user', icon: 'user', act: () => go('users') },
      { label: 'Edit profile', icon: 'edit', act: () => userMenu(p, this.avatar) }
    ], this.avatar, p?.name);
  }
  openStore(s) { play('launch'); tryCall('openStore', s.id); }
  stores(el) { menu(app.state.stores.map((s) => ({ label: s.name, icon: 'bag', act: () => this.openStore(s) })), el, 'Stores'); }
}

const warmed = new Map();
/** Loads and unpacks a picture you are likely to reach next. Keeps the last few. */
function warm(src) {
  if (!src || warmed.has(src)) return;
  const img = new Image();
  img.src = src;
  img.decode().catch(() => {});
  warmed.set(src, img);
  if (warmed.size > 12) warmed.delete(warmed.keys().next().value);
}
