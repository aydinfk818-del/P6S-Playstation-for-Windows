'use strict';
// Thin wrappers over the few Win32 calls the launcher needs. Everything here is
// optional: if the native module cannot load, callers get empty results.
let api = null;
let loadError = null;

try {
  const koffi = require('koffi');
  const k = koffi.load('kernel32.dll');
  const u = koffi.load('user32.dll');
  const ps = koffi.load('psapi.dll');
  api = {
    EnumProcesses: ps.func('int __stdcall EnumProcesses(_Out_ uint32_t *ids, uint32_t cb, _Out_ uint32_t *needed)'),
    OpenProcess: k.func('intptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)'),
    CloseHandle: k.func('int __stdcall CloseHandle(intptr_t h)'),
    ImageName: k.func('int __stdcall QueryFullProcessImageNameW(intptr_t h, uint32_t flags, _Out_ uint16_t *buf, _Inout_ uint32_t *n)'),
    GetTopWindow: u.func('intptr_t __stdcall GetTopWindow(intptr_t h)'),
    GetWindow: u.func('intptr_t __stdcall GetWindow(intptr_t h, uint32_t cmd)'),
    WindowPid: u.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t h, _Out_ uint32_t *pid)'),
    IsWindowVisible: u.func('int __stdcall IsWindowVisible(intptr_t h)'),
    IsIconic: u.func('int __stdcall IsIconic(intptr_t h)'),
    ShowWindow: u.func('int __stdcall ShowWindow(intptr_t h, int cmd)'),
    SetForegroundWindow: u.func('int __stdcall SetForegroundWindow(intptr_t h)'),
    PostMessageW: u.func('int __stdcall PostMessageW(intptr_t h, uint32_t msg, uintptr_t w, intptr_t l)'),
    GetWindowTextLengthW: u.func('int __stdcall GetWindowTextLengthW(intptr_t h)'),
    keybd_event: u.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'),
    koffi
  };
} catch (e) {
  loadError = e;
}

const ids = new Uint32Array(8192);
const nameBuf = Buffer.alloc(4096);

/** Every process whose image path we are allowed to read. */
function processes() {
  if (!api) return [];
  const needed = [0];
  if (!api.EnumProcesses(ids, ids.byteLength, needed)) return [];
  const out = [];
  for (let i = 0, n = needed[0] / 4; i < n; i++) {
    const h = api.OpenProcess(0x1000, 0, ids[i]); // PROCESS_QUERY_LIMITED_INFORMATION
    if (!h) continue;
    const len = [2048];
    if (api.ImageName(h, 0, nameBuf, len)) {
      out.push({ pid: ids[i], path: nameBuf.toString('utf16le', 0, len[0] * 2) });
    }
    api.CloseHandle(h);
  }
  return out;
}

/** Visible, titled top-level windows as { hwnd, pid }, front to back. */
function windows() {
  if (!api) return [];
  const out = [];
  let h = api.GetTopWindow(0);
  for (let i = 0; h && i < 10000; i++) {
    if (api.IsWindowVisible(h) && api.GetWindowTextLengthW(h) > 0) {
      const pid = [0];
      api.WindowPid(h, pid);
      out.push({ hwnd: h, pid: pid[0] });
    }
    h = api.GetWindow(h, 2); // GW_HWNDNEXT
  }
  return out;
}

function tapKey(vk) {
  if (!api) return;
  api.keybd_event(vk, 0, 0, 0);
  api.keybd_event(vk, 0, 2, 0);
}

/** Windows only lets the process that made the last input take the foreground,
 *  so send an unassigned key (0xE8) first. */
function toFront(hwnd) {
  if (!api) return false;
  if (api.IsIconic(hwnd)) api.ShowWindow(hwnd, 9);
  tapKey(0xe8);
  return !!api.SetForegroundWindow(hwnd);
}

const closeWindow = (hwnd) => (api ? !!api.PostMessageW(hwnd, 0x0010, 0, 0) : false);

const KEYS = { mute: 0xad, volumeDown: 0xae, volumeUp: 0xaf, next: 0xb0, previous: 0xb1, playPause: 0xb3 };
function mediaKey(name) {
  if (KEYS[name]) tapKey(KEYS[name]);
}

function sleepPc() {
  if (!api) return false;
  const p = api.koffi.load('powrprof.dll');
  return !!p.func('uint8_t __stdcall SetSuspendState(uint8_t hibernate, uint8_t force, uint8_t wakeDisabled)')(0, 0, 0);
}

module.exports = { processes, windows, toFront, closeWindow, mediaKey, sleepPc, available: () => !!api, error: () => loadError };
