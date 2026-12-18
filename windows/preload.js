// What the page needs from the Windows app: the Bluetooth device list (app/js/device-picker.js), the app's version and
// "download and install" (app/js/update.js). The rest of the page
// runs as the plain web app, with Web MIDI and Web Bluetooth from Electron's Chromium.
const { contextBridge, ipcRenderer } = require('electron');

let btListener = null;
ipcRenderer.on('hompero:bt-devices', (_e, list) => btListener?.(list));

contextBridge.exposeInMainWorld('hompero', {
  platform: 'windows',
  /** Bluetooth scan results for the "Select a device" popup, and the user's pick ('' = cancel). */
  bt: { on: (cb) => { btListener = cb; }, off: () => { btListener = null; }, choose: (id) => ipcRenderer.send('hompero:bt-choose', String(id ?? '')) },
  version: () => ipcRenderer.invoke('hompero:version'),
  /** r = a release from update.js; progress(0..1). Resolves when the setup has started (the app then closes). */
  installUpdate: (r, progress) => {
    const on = (_e, p) => progress?.(p);
    ipcRenderer.on('hompero:progress', on);
    return ipcRenderer.invoke('hompero:install', { url: r.url, name: r.name, bytes: r.bytes, sha256: r.sha256 })
      .finally(() => ipcRenderer.removeListener('hompero:progress', on));
  },
});
