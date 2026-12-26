'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  settings: {
    fullscreen: true,
    theme: 'cobalt',
    reduceMotion: false,
    clock24: true,
    uiSounds: true,
    music: true,
    volume: 0.6,
    vibration: true,
    glyphs: 'auto',
    confirm: 'auto',
    holdToReturn: true,
    afterLaunch: 'minimize',
    returnOnExit: true,
    onlineArt: true,
    startWithWindows: false,
    openLastUser: false
  },
  profiles: [],
  activeProfile: null,
  customGames: [],
  customMedia: [],
  play: {},
  overrides: {},
  padMaps: {},
  library: []
};

class Store {
  constructor(file) {
    this.file = file;
    this.timer = null;
    this.data = this.read();
  }

  read() {
    for (const f of [this.file, this.file + '.bak']) {
      try {
        const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
        return { ...structuredClone(DEFAULTS), ...raw, settings: { ...DEFAULTS.settings, ...raw.settings } };
      } catch { /* missing or damaged: try the backup, then the defaults */ }
    }
    return structuredClone(DEFAULTS);
  }

  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.bak');
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store, DEFAULTS };
