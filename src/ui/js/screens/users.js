import { app, h, go, Area, icon, face, time, tryCall, toast } from '../core.js';
import { menu, typeText, pickAvatar, ask, powerMenu } from '../dialogs.js';
import { icons, glyph } from '../art.js';
import { play } from '../sound.js';

export async function createUser() {
  const first = !app.state.profiles.length;
  const suggestion = first ? app.state.user.slice(0, 1).toUpperCase() + app.state.user.slice(1) : '';
  const name = await typeText({ title: 'What should we call you?', value: suggestion, max: 18, doneLabel: 'Next' });
  if (!name) return null;
  const pick = await pickAvatar(app.state.profiles.length);
  return tryCall('saveProfile', { name, ...(pick || { avatar: app.state.profiles.length }) });
}

export function userMenu(p, anchor) {
  menu([
    { label: 'Change name', icon: 'edit', act: async () => { const name = await typeText({ title: 'Change name', value: p.name, max: 18 }); if (name) tryCall('saveProfile', { id: p.id, name }); } },
    { label: 'Change avatar', icon: 'picture', act: async () => { const v = await pickAvatar(p.avatar); if (v) tryCall('saveProfile', { id: p.id, ...v }); } },
    { label: 'Delete user', icon: 'trash', danger: true, act: async () => {
      if (await ask({ title: `Delete ${p.name}?`, text: 'Their favorites and hidden games are removed. Your games and saves are not touched.', buttons: [{ label: 'Delete', value: true }, { label: 'Cancel', value: false }], focus: 1 })) {
        const active = app.state.activeProfile === p.id;
        await tryCall('deleteProfile', p.id);
        if (active) go('users');
      }
    } }
  ], anchor, p.name);
}

export class Users {
  constructor() {
    this.clock = h('span.clock');
    this.title = h('h1'); this.sub = h('p.sub');
    this.row = h('div.user-row');
    this.power = h('button.round.power', { act: () => powerMenu(this.power), 'aria-label': 'Power' }, icon('power'));
    this.el = h('section.screen.users', null, h('div.corner', null, this.clock), h('header', null, this.title, this.sub), this.row, this.power);
    this.area = new Area(this.el, { onFocus: () => this.badge() });
  }
  enter() {
    app.backdrop.mode('welcome');
    app.backdrop.cover(false);
    this.area.cur?.classList.remove('focus');
    this.area.cur = null;
    this.refresh();
  }
  refresh() {
    const { profiles } = app.state;
    this.clock.textContent = time();
    this.title.textContent = profiles.length ? 'Welcome Back to P6S' : 'Welcome to P6S';
    this.sub.textContent = profiles.length ? "Who's using this controller?" : 'Create a user to get started.';
    const sig = JSON.stringify(profiles);
    if (this.sig !== sig) {
      const keep = this.area.cur?.dataset.id;
      this.sig = sig;
      const add = h('button.user.add', { 'data-id': 'add', act: () => this.add() }, h('span.face.blank', null, icon('plus')), h('span.who', null, 'Add User'));
      this.row.replaceChildren(...(profiles.length < 8 ? [add] : []), ...profiles.map((p) => h('button.user', { 'data-id': p.id, act: () => this.choose(p) }, h('span.using', { html: `<b>1</b><i class="icon">${icons.pad}</i>` }), face(p), h('span.who', null, p.name), h('span.opt-hint'))));
      this.area.cur = null;
      const want = [keep !== 'add' && keep, app.state.activeProfile, profiles[0]?.id, 'add'].find((id) => id && this.row.querySelector(`[data-id="${id}"]`));
      this.area.focus(this.row.querySelector(`[data-id="${want}"]`), { quiet: true, instant: true });
    } else if (!this.area.cur) {
      this.area.focus(this.row.querySelector(`[data-id="${app.state.activeProfile || profiles[0]?.id || 'add'}"]`), { quiet: true, instant: true });
    }
    this.badge();
  }
  badge() {
    const n = (app.input.last && app.input.list.findIndex((p) => p.key === app.input.last.key) + 1) || 1;
    this.row.querySelectorAll('.using b').forEach((b) => { b.textContent = n; });
    this.row.querySelectorAll('.opt-hint').forEach((o) => { o.innerHTML = `${glyph('start', app.input)}Options`; });
  }
  async add() {
    play('select');
    const id = await createUser();
    if (id) this.area.focus(this.row.querySelector(`[data-id="${id}"]`), { quiet: true });
  }
  async choose(p) {
    play('select');
    app.input.rumble('bump');
    await tryCall('useProfile', p.id);
    toast('user', `Welcome, ${p.name}.`);
    go('home', { fresh: true });
  }
  current() { return app.state.profiles.find((x) => x.id === this.area.cur?.dataset.id); }
  hints() { return [['confirm', 'Select']]; }
  on(a, ev) {
    if (a === 'start' && this.current()) userMenu(this.current(), this.area.cur.querySelector('.face'));
    else if (a !== 'back') this.area.on(a, ev);
  }
}
