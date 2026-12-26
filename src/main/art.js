'use strict';
// Artwork, descriptions and news. Local files win; missing pieces come from the
// public Steam and Microsoft Store catalogues and are cached on disk.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KNOWN = { // store pages a plain name search does not find
  fortnite: 'BT5P2X999VH2', 'among us': '9NG07QJNK38J', 'fall guys': '9PMXH5249DG5',
  roblox: '9PMF91N3LZ3M', valorant: '9NKCCHCFTHV2'
};
const DAY = 86400000;
const norm = (s) => String(s || '').toLowerCase().replace(/[™®©]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const https = (u) => (u && u.startsWith('//') ? 'https:' + u : u);

class Art {
  constructor(dir, online) {
    this.dir = dir;
    this.online = online;
    this.index = path.join(dir, 'index.json');
    try { this.db = JSON.parse(fs.readFileSync(this.index, 'utf8')); } catch { this.db = {}; }
    this.news = new Map();
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.index, JSON.stringify(this.db));
  }

  async json(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'P6S/1.0', 'Accept-Language': 'en-US' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  /** Downloads an image once; returns its path, or undefined when it is not an image. */
  async image(url) {
    if (!url) return undefined;
    const name = crypto.createHash('sha1').update(url).digest('hex');
    const file = path.join(this.dir, name);
    if (fs.existsSync(file)) return file;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) return undefined;
      const body = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(file, body);
      return file;
    } catch { return undefined; }
  }

  async microsoft(id) {
    const d = await this.json(`https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${id}&market=US&languages=en-us`);
    const l = d.Products?.[0]?.LocalizedProperties?.[0];
    if (!l) return null;
    const img = (...purposes) => {
      for (const p of purposes) {
        const i = l.Images.filter((x) => x.ImagePurpose === p).sort((a, b) => b.Width - a.Width)[0];
        if (i) return { url: https(i.Uri), color: i.BackgroundColor };
      }
      return {};
    };
    const sized = (i, w, h) => i.url && `${i.url}?w=${w}&h=${h}&q=90`;
    return {
      tile: sized(img('BoxArt', 'FeaturePromotionalSquareArt'), 640, 640),
      cover: sized(img('Poster'), 600, 900),
      hero: sized(img('SuperHeroArt'), 1920, 1080),
      logo: img('Tile', 'Logo').url, logoColor: img('Tile', 'Logo').color,
      description: l.ShortDescription || l.ProductDescription, developer: l.DeveloperName || l.PublisherName
    };
  }

  async microsoftByName(name) {
    const n = norm(name);
    if (KNOWN[n]) return KNOWN[n];
    const d = await this.json('https://www.microsoft.com/msstoreapiprod/api/autosuggest?market=en-us&clientId=7F27B536-CF6B-4C65-8638-A0F8CBDFCA65' +
      `&sources=DCatAll-Products&filter=%2BClientType%3AStoreWeb&counts=10&query=${encodeURIComponent(name)}`);
    for (const set of d.ResultSets || []) {
      for (const s of set.Suggests || []) {
        if (s.Source === 'Game' && norm(s.Title) === n) return s.Metas.find((m) => m.Key === 'BigCatalogId')?.Value;
      }
    }
    return null;
  }

  async steamByName(name) {
    const d = await this.json(`https://store.steampowered.com/api/storesearch/?cc=us&l=en&term=${encodeURIComponent(name)}`);
    return (d.items || []).find((i) => norm(i.name) === norm(name))?.id || null;
  }

  /** Games on Steam whose name matches, for picking by hand. */
  async search(name) {
    if (!norm(name)) return [];
    const d = await this.json(`https://store.steampowered.com/api/storesearch/?cc=us&l=en&term=${encodeURIComponent(name)}`);
    const extra = /\b(soundtrack|ost|art ?book|wallpapers?)\b/i;
    return (d.items || []).filter((i) => i.type === 'app' && (extra.test(name) || !extra.test(i.name))).slice(0, 8)
      .map((i) => ({ id: String(i.id), name: i.name, image: i.tiny_image, cover: `https://shared.steamstatic.com/store_item_assets/steam/apps/${i.id}/library_600x900.jpg` }));
  }

  async steam(id) {
    const d = (await this.json(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english`))[id]?.data;
    if (!d) return null;
    const plain = (s) => s && s.replace(/<[^>]*>/g, '').replace(/&(amp|quot|lt|gt|#39);/g, (_, e) => ({ amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'" }[e]));
    return {
      description: plain(d.short_description), developer: d.developers?.[0], released: d.release_date?.date,
      genres: (d.genres || []).slice(0, 3).map((g) => g.description),
      header: d.header_image, backdrop: d.background_raw || d.background, shot: d.screenshots?.[0]?.path_full
    };
  }

  /** Returns { tile, cover, hero, logo, icon, description, developer, ... } for a game. */
  async resolve(game) {
    const chosen = game.artId; // a Steam page picked by hand beats everything else
    const local = game.art || {};
    const merge = (data) => (chosen ? { ...clean(local), ...data } : { ...data, ...clean(local) });
    const cached = this.db[game.id];
    const complete = cached && cached.name === game.name && cached.from === chosen && Date.now() - cached.at < (cached.ok ? 30 : 1) * DAY;
    if (complete || !(this.online() || chosen || game.wish)) return merge(cached?.data);

    const out = {};
    let ok = true;
    const attempt = async (fn) => { try { return await fn(); } catch { ok = false; return null; } };

    const ms = chosen || game.wish ? null : await attempt(async () => {
      const id = game.storeId || (await this.microsoftByName(game.name));
      return id ? this.microsoft(id) : null;
    });
    let steamId = chosen || game.steamId;
    if (!steamId && !ms && game.source !== 'media') steamId = await attempt(() => this.steamByName(game.name));
    const st = steamId ? await attempt(() => this.steam(steamId)) : null;
    const cdn = (f) => `https://shared.steamstatic.com/store_item_assets/steam/apps/${steamId}/${f}`;

    out.tile = await this.image(ms?.tile);
    if (chosen || !local.cover) out.cover = await this.image(ms?.cover) || await this.image(game.remoteArt?.cover) || (steamId && await this.image(cdn('library_600x900_2x.jpg'))) || await this.image(st?.header);
    if (chosen || !local.hero) {
      out.hero = await this.image(ms?.hero) || (steamId && await this.image(cdn('library_hero.jpg'))) ||
        await this.image(st?.backdrop) || await this.image(st?.shot) || await this.image(game.remoteArt?.wide);
    }
    if (chosen || !local.logo) out.logo = await this.image(game.remoteArt?.logo) || (steamId && await this.image(cdn('logo.png')));
    if (game.source === 'media') { out.icon = await this.image(ms?.logo); out.iconColor = ms?.logoColor; }
    Object.assign(out, {
      description: firstLines(st?.description || ms?.description), developer: st?.developer || ms?.developer,
      released: st?.released, genres: st?.genres
    });
    const data = clean(out);
    this.db[game.id] = { at: Date.now(), ok, name: game.name, from: chosen, data };
    this.save();
    return merge(data);
  }

  forget(id) {
    delete this.db[id];
    this.save();
  }

  async getNews(steamId) {
    const hit = this.news.get(steamId);
    if (hit && Date.now() - hit.at < 3600000) return hit.items;
    if (!this.online()) return [];
    try {
      const d = await this.json(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${steamId}&count=6&maxlength=0&feeds=steam_community_announcements`);
      const items = (d.appnews?.newsitems || []).map((n) => {
        const blocks = bbcode(n.contents || '');
        return { title: n.title, date: n.date * 1000, image: blocks.find((b) => b.type === 'img')?.src || null, blocks };
      });
      this.news.set(steamId, { at: Date.now(), items });
      return items;
    } catch { return []; }
  }
}

function clean(o) {
  return Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false));
}

/** The opening sentences of a store description, short enough for two lines. */
function firstLines(s, max = 170) {
  if (!s) return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  let out = '';
  for (const sentence of t.match(/[^.!?]+[.!?]+(\s|$)/g) || []) {
    if ((out + sentence).trim().length > max) break;
    out += sentence;
  }
  return out.trim() || t.slice(0, max).replace(/[\s,;:.–-]*\S*$/, '') + '…';
}

const NEWS_IMAGE = /^https:\/\/([a-z0-9-]+\.)*(steamstatic\.com|akamaihd\.net|steamusercontent\.com)\//i;

/** Turns Steam's announcement markup into simple text and image blocks. */
function bbcode(src) {
  const blocks = [];
  const text = src.replace(/\{STEAM_CLAN_IMAGE\}/g, 'https://clan.akamai.steamstatic.com/images')
    .replace(/\[img(?:\s+src="([^"]+)")?[^\]]*\]([^[]*)\[\/img\]/gi, (_, a, b) => `\n\u0001img ${a || b}\n`)
    .replace(/\[h[1-6]\]/gi, '\n\u0001h ').replace(/\[\/h[1-6]\]/gi, '\n')
    .replace(/\[\*\]/g, '\n\u0001li ').replace(/\[\/(p|list|olist|\*)\]/gi, '\n').replace(/\[(p|br)[^\]]*\]/gi, '\n')
    .replace(/\[\/?[a-z*][^\]]*\]/gi, '').replace(/<[^>]*>/g, '');
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('\u0001img ')) {
      const url = t.slice(5).trim();
      if (NEWS_IMAGE.test(url)) blocks.push({ type: 'img', src: url });
    } else if (t.startsWith('\u0001h ')) blocks.push({ type: 'h', text: t.slice(3).trim() });
    else if (t.startsWith('\u0001li ')) blocks.push({ type: 'li', text: t.slice(4).trim() });
    else blocks.push({ type: 'p', text: t.replace(/\u0001(li|h)?/g, '') });
  }
  return blocks.filter((b) => b.type === 'img' || b.text);
}

/** True when a WebP file says it has see-through parts. */
function webpAlpha(file) {
  const b = Buffer.alloc(30);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, b, 0, 30, 0); } finally { fs.closeSync(fd); }
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return false;
  const kind = b.toString('latin1', 12, 16);
  return kind === 'VP8X' ? !!(b[20] & 0x10) : kind === 'VP8L' ? !!(b[24] & 0x10) : false;
}

module.exports = { Art, bbcode, norm, webpAlpha };
