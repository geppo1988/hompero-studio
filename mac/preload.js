// What the page needs from the Mac app: the Bluetooth device list (app/js/device-picker.js), the app's version and
// the processor (app/js/update.js: the update notice names the right .dmg, the browser downloads it).
const { contextBridge, ipcRenderer } = require('electron');

let btListener = null;
ipcRenderer.on('hompero:bt-devices', (_e, list) => btListener?.(list));

contextBridge.exposeInMainWorld('hompero', {
  platform: 'mac',
  /** Bluetooth scan results for the "Select a device" popup, and the user's pick ('' = cancel). */
  bt: { on: (cb) => { btListener = cb; }, off: () => { btListener = null; }, choose: (id) => ipcRenderer.send('hompero:bt-choose', String(id ?? '')) },
  version: () => ipcRenderer.invoke('hompero:version'),
  arch: () => ipcRenderer.invoke('hompero:arch'),
});
