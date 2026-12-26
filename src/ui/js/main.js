import { app, h, push, call, dispatch, go, top, refresh, hints, toast, mouse, currentScreen, closeAll } from './core.js';
import { Input } from './input.js';
import { Backdrop } from './backdrop.js';
import * as sound from './sound.js';
import { ring, run, startScrolling, setCalm } from './motion.js';
import { onGameEvent } from './actions.js';
import { toggleControl, controlOpen } from './control.js';
import { Boot } from './screens/boot.js';
import { Users } from './screens/users.js';
import { Home } from './screens/home.js';
import { Library } from './screens/library.js';
import { Search } from './screens/search.js';
import { Settings } from './screens/settings.js';

const $ = (id) => document.getElementById(id);

function apply(state) {
  const old = app.state?.settings;
  app.state = state;
  const s = state.settings;
  if (JSON.stringify(old) !== JSON.stringify(s)) {
    sound.configure(s);
    app.backdrop.setTheme(s.theme);
    app.backdrop.setStill(s.reduceMotion);
    document.body.classList.toggle('calm', s.reduceMotion);
    setCalm(s.reduceMotion);
  }
}

function action(a, ev) {
  if (a === 'fullscreen') { call('setting', 'fullscreen', !app.state.settings.fullscreen); return; }
  const here = currentScreen();
  const quick = (a === 'guide' || a === 'select') && here !== app.screens.boot && here !== app.screens.users;
  if (quick && !ev.repeat && (controlOpen() || !top()?.solid)) { if (!controlOpen() && top() !== here) closeAll(); toggleControl(); return; }
  if (a === 'guide' || a === 'select') { if (here === app.screens.boot) dispatch(a, ev); return; }
  dispatch(a, ev);
}

/** Everything that moves or makes noise stops while another window is in front. */
function awake() {
  const on = document.hasFocus();
  document.body.classList.toggle('asleep', !on);
  if (on) app.backdrop.start(); else app.backdrop.stop();
  run(on);
  sound.music(on && currentScreen() !== app.screens.boot && !document.querySelector('.launching'));
}

async function start() {
  app.backdrop = new Backdrop($('gl'), $('dots'));
  apply(await call('state'));
  sound.prepare();
  app.input = new Input({
    settings: () => app.state.settings, maps: () => app.state.padMaps, emit: action,
    events: {
      connected: (p) => { toast('pad', `${p.name} connected.`); refresh(); },
      disconnected: (p) => { toast('pad', `${p.name} disconnected.`); refresh(); },
      style: () => refresh(),
      holdReturn: () => call('comeBack')
    }
  });
  Object.assign(app.screens, { boot: new Boot(), users: new Users(), home: new Home(), library: new Library(), search: new Search(), settings: new Settings() });
  startScrolling();
  app.screens.home.animate();
  ring.mount($('ring'));
  window.bridge.on((type, data) => {
    if (type === 'state') { apply(data); refresh(); } else onGameEvent(type, data);
  });
  mouse();
  addEventListener('focus', awake);
  addEventListener('blur', awake);
  const minute = () => { refresh(); setTimeout(minute, 60000 - (Date.now() % 60000) + 50); };
  setTimeout(minute, 60000 - (Date.now() % 60000) + 50);
  go('boot');
  awake();
  app.backdrop.start();
  if (!document.hasFocus()) setTimeout(awake, 400);
}

start().catch((e) => {
  document.body.append(h('p.fatal', null, `P6S could not start: ${e.message}`));
  console.error(e);
});
export { push, hints };
