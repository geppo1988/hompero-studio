// What the page needs from the Mac app: the Bluetooth device list (app/js/device-picker.js). No update check: update.js only
// knows 'windows' and Android, so with 'mac' it never contacts the site.
const { contextBridge, ipcRenderer } = require('electron');

let btListener = null;
ipcRenderer.on('hompero:bt-devices', (_e, list) => btListener?.(list));

contextBridge.exposeInMainWorld('hompero', {
  platform: 'mac',
  /** Bluetooth scan results for the "Select a device" popup, and the user's pick ('' = cancel). */
  bt: { on: (cb) => { btListener = cb; }, off: () => { btListener = null; }, choose: (id) => ipcRenderer.send('hompero:bt-choose', String(id ?? '')) },
});
