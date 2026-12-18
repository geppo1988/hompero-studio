// Only what the update notice needs (app/js/update.js): the app's version and "download and install". The rest of the page
// runs as the plain web app, with Web MIDI and Web Bluetooth from Electron's Chromium.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hompero', {
  platform: 'windows',
  version: () => ipcRenderer.invoke('hompero:version'),
  /** r = a release from update.js; progress(0..1). Resolves when the setup has started (the app then closes). */
  installUpdate: (r, progress) => {
    const on = (_e, p) => progress?.(p);
    ipcRenderer.on('hompero:progress', on);
    return ipcRenderer.invoke('hompero:install', { url: r.url, name: r.name, bytes: r.bytes, sha256: r.sha256 })
      .finally(() => ipcRenderer.removeListener('hompero:progress', on));
  },
});
