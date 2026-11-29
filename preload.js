const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('call', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  onProgress: fn => ipcRenderer.on('progress', (_, p) => fn(p))
});
