import { app, h, go, call } from '../core.js';
import { logo, icons } from '../art.js';
import { play } from '../sound.js';

/** The opening screen. Browsers only reveal a controller after a button press, so it asks for one. */
export class Boot {
  constructor() {
    this.prompt = h('p.press');
    this.el = h('section.screen.boot', null, h('div.boot-mid', null, h('div.boot-logo', { html: logo }), this.prompt));
    this.ready = false;
    this.el.addEventListener('click', () => this.next());
  }
  enter() {
    app.backdrop.mode('welcome');
    this.refresh();
    play('boot');
    setTimeout(() => { this.ready = true; this.el.classList.add('waiting'); }, 1500);
  }
  refresh() { this.prompt.innerHTML = `<i class="icon">${icons.pad}</i>Press any button on your controller`; }
  hints() { return []; }
  on(a, ev) { if (a !== 'scroll' && !ev.repeat) this.next(); }
  async next() {
    if (!this.ready) return;
    this.ready = false;
    play('select');
    const { settings, activeProfile } = app.state;
    if (settings.openLastUser && activeProfile) { go('home'); return; }
    await call('useProfile', activeProfile);
    go('users');
  }
}
