const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vybeDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  version: '1.0.0',
  onMediaCommand: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('vybe:media-command', handler);
    return () => ipcRenderer.removeListener('vybe:media-command', handler);
  },
});
