'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bridge', {
  call: async (name, ...args) => {
    const r = await ipcRenderer.invoke('p6s', name, ...args);
    if (r.error) throw new Error(r.error);
    return r.ok;
  },
  on: (fn) => ipcRenderer.on('p6s', (_, type, data) => fn(type, data))
});
