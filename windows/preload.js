// What the page needs from the Windows app: the Bluetooth device list (app/js/device-picker.js), the app's version and
// "download and install" (app/js/update.js). The rest of the page
// runs as the plain web app, with Web MIDI and Web Bluetooth from Electron's Chromium.
const { contextBridge, ipcRenderer } = require('electron');

let btListener = null;
ipcRenderer.on('hompero:bt-devices', (_e, list) => btListener?.(list));

// Agent access (app/js/agent/): only for the app's own page. main.js checks the sender of every call again (agent/host.js).
const agentCall = (name) => (...a) => ipcRenderer.invoke(`hompero:agent-${name}`, ...a);
const agent = location.protocol === 'http:' && location.hostname === 'localhost' && !window.opener ? {
  info: agentCall('info'), start: agentCall('start'), stop: agentCall('stop'), result: agentCall('result'), newKey: agentCall('new-key'), copy: agentCall('copy'), attention: agentCall('attention'), awake: agentCall('awake'),
  readFiles: agentCall('read-files'), save: agentCall('save'), showFolder: agentCall('show-folder'), installExtension: agentCall('install-extension'),
  onCall: (cb) => { ipcRenderer.removeAllListeners('hompero:agent-call'); ipcRenderer.on('hompero:agent-call', (_e, c) => cb(c)); }, onCancel: (cb) => { ipcRenderer.removeAllListeners('hompero:agent-cancel'); ipcRenderer.on('hompero:agent-cancel', (_e, id) => cb(id)); },
} : null;

contextBridge.exposeInMainWorld('hompero', {
  ...(agent ? { agent } : {}),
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
