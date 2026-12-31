// Hompero Studio for Mac (derived from windows/main.js by make.py): the web app's own files served from inside the app on http://localhost (no internet needed),
// shown in Electron's Chromium, which has Web MIDI (SysEx) and Web Bluetooth. Internet is used only for TONE3000.
const { app, BrowserWindow, Menu, session, dialog, shell, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.HOMPERO_SELFTEST ? 47809 : 47808; // fixed (the self-test uses its own, beside an open app), so the TONE3000 return address stays the same: http://localhost:47808/t3k_callback.html
const ROOT = path.join(__dirname, 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.wav': 'audio/wav' };

function serve() {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  });
  return new Promise((ok, no) => { server.once('error', no); server.listen(PORT, '127.0.0.1', () => ok(server)); });
}

const ORIGIN = `http://localhost:${PORT}`;
const ours = (url) => { try { return new URL(url).origin === ORIGIN; } catch { return false; } };

function permissions(ses) {
  const allowed = new Set(['midi', 'midiSysex', 'bluetooth', 'clipboard-sanitized-write', 'fileSystem']);
  ses.setPermissionRequestHandler((wc, perm, done, details) => done(allowed.has(perm) && ours(details.requestingUrl ?? wc.getURL())));
  ses.setPermissionCheckHandler((wc, perm, origin) => allowed.has(perm) && ours(origin));
  ses.setDevicePermissionHandler(() => true);
}

/** Web Bluetooth: Chromium scans and asks the app to pick a device; every list goes to the page's "Select a device" popup
 *  (app/js/device-picker.js) and the row the user picks comes back here. '' = cancel. */
function bluetoothChooser(win) {
  let pick = null;
  win.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    pick = callback;
    win.webContents.send('hompero:bt-devices', devices.map((d) => ({ id: d.deviceId, name: d.deviceName })));
  });
  ipcMain.on('hompero:bt-choose', (_e, id) => { const cb = pick; pick = null; cb?.(typeof id === 'string' ? id : ''); });
}

/** Update notice (app/js/update.js): the version and the processor, to name the right .dmg. The browser downloads it.
 *  An Intel app on an Apple silicon Mac (Rosetta) is offered the Apple silicon file. */
function about() {
  ipcMain.handle('hompero:version', () => require('./package.json').version); // not app.getVersion(): unpacked runs give Electron's
  ipcMain.handle('hompero:arch', () => (app.runningUnderARM64Translation ? 'arm64' : process.arch));
}

/** The Mac menu. Without an Edit menu, Cmd+C / Cmd+V do nothing on a Mac. Cmd+Z: the text field's own undo, else the page's Undo. */
function undo(win) {
  win.webContents.executeJavaScript(`(() => { const e = document.activeElement;
    if (e && /INPUT|TEXTAREA/.test(e.tagName)) return true;
    (e ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true, cancelable: true })); return false; })()`)
    .then((text) => { if (text) win.webContents.undo(); }).catch(() => {});
}
function menu(win) {
  const mac = process.platform === 'darwin'; // the other systems only run this file for the tests
  return Menu.buildFromTemplate([
    ...(mac ? [{ label: 'Hompero Studio', submenu: [
      { role: 'hide', label: 'Hide Hompero Studio' }, { role: 'hideOthers', label: 'Hide Others' }, { role: 'unhide', label: 'Show All' },
      { type: 'separator' }, { role: 'quit', label: 'Quit Hompero Studio' }] }] : []),
    { label: 'Edit', submenu: [
      { id: 'undo', label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => { if (!win.isDestroyed()) undo(win); } }, { type: 'separator' },
      { role: 'cut', label: 'Cut' }, { role: 'copy', label: 'Copy' }, { role: 'paste', label: 'Paste' }, { role: 'selectAll', label: 'Select All' }] },
    { label: 'View', submenu: [
      { role: 'resetZoom', label: 'Actual Size' }, { role: 'zoomIn', label: 'Zoom In' }, { role: 'zoomOut', label: 'Zoom Out' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Full Screen' }] },
    { label: 'Window', role: 'window', submenu: [{ role: 'minimize', label: 'Minimize' }, { role: 'close', label: 'Close' }] },
  ]);
}

async function start() {
  try { await serve(); } catch (e) {
    dialog.showErrorBox('Hompero Studio', `Port ${PORT} is in use, maybe Hompero Studio is already open.\n\n${e.message}`);
    app.quit(); return;
  }
  permissions(session.defaultSession);
  about();
  const win = new BrowserWindow({ width: 1400, height: 900, minWidth: 380, minHeight: 600, backgroundColor: '#14151b', title: 'Hompero Studio',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false } });
  Menu.setApplicationMenu(menu(win));
  bluetoothChooser(win);
  // TONE3000 sign-in opens as a child window (it must keep `opener`); other links open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 't3k_select' || ours(url) && url.endsWith('t3k_callback.html')) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 760, autoHideMenuBar: true, parent: win, backgroundColor: '#14151b' } };
    }
    if (/^https?:/.test(url) && !ours(url)) shell.openExternal(url);
    else if (ours(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } }; // LICENSES.txt etc.
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!ours(url)) { e.preventDefault(); shell.openExternal(url); } });
  win.loadURL(`${ORIGIN}/${process.env.HOMPERO_SELFTEST === '1' ? '?demo' : ''}`);
  if (process.env.HOMPERO_SELFTEST) selftest(win);
}

/** Checks run by selftest.js: Web MIDI with SysEx, the app's own files, the demo, then a screenshot. */
function selftest(win) {
  win.webContents.on('console-message', (...a) => { const m = a[0]?.message ?? a[2]; console.log('page:', m); });
  win.webContents.once('did-finish-load', async () => {
    await new Promise((r) => setTimeout(r, 2500));
    const out = await win.webContents.executeJavaScript(`(async () => {
      const r = {};
      try { const a = await navigator.requestMIDIAccess({ sysex: true }); r.midi = 'ok, ' + a.inputs.size + ' inputs: ' + [...a.inputs.values()].map((p) => p.name).join(', '); } catch (e) { r.midi = 'ERROR ' + e.message; }
      r.bluetooth = Boolean(navigator.bluetooth);
      r.info = (await (await fetch('data/effect_info.json')).json()) ? 'ok' : 'no';
      r.demo = document.querySelector('#patch-name')?.textContent;
      r.pictures = await Promise.all(['img/aco/jumbo.webp', 'fonts/Oswald.ttf', 'data/library.json'].map((u) => fetch(u).then((x) => x.status)));
      r.subtle = Boolean(crypto.subtle); r.platform = window.hompero.platform; r.version = await window.hompero.version(); r.arch = await window.hompero.arch();
      const mode = ${JSON.stringify(process.env.HOMPERO_SELFTEST)};
      if (mode === 'pedal' || mode === 'bt') { // the real pedal: the Connect button (USB) or the Bluetooth link, read only
        document.querySelector(mode === 'bt' ? '[data-bt]' : '[data-connect]').click();
        for (let i = 0; i < (mode === 'bt' ? 160 : 40) && !document.body.classList.contains('connected') && !document.querySelector('#patch-name')?.textContent; i++) await new Promise((w) => setTimeout(w, 250));
        await new Promise((w) => setTimeout(w, 1500));
        r.pedal = { patch: document.querySelector('#patch-name')?.textContent, status: document.querySelector('.status, #status')?.textContent, start: document.body.classList.contains('start'), toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent) };
      }
      if (mode === 'picker') { // the "Select a device" popup with the real pedal: USB list, Bluetooth list, then connect over USB (read only)
        const wait = (ms) => new Promise((w) => setTimeout(w, ms)), rows = () => [...document.querySelectorAll('#picker .picker-list > *')].map((x) => x.innerText.replace(/\s+/g, ' '));
        document.querySelector('[data-connect]').click(); await wait(2500); r.usb = rows();
        [...document.querySelectorAll('.picker-tabs button')].find((b) => b.textContent === 'Bluetooth').click(); await wait(12000); r.bt = rows();
        if (!${JSON.stringify(Boolean(process.env.HOMPERO_BTCONNECT))}) { [...document.querySelectorAll('.picker-tabs button')].find((b) => b.textContent === 'USB').click(); await wait(2500); }
        document.querySelector('#picker .picker-row.ampero')?.click(); if (${JSON.stringify(Boolean(process.env.HOMPERO_BTCONNECT))}) await wait(30000);
        for (let i = 0; i < 60 && !document.querySelector('#patch-name')?.textContent; i++) await wait(250);
        await wait(1500); r.connected = document.querySelector('#patch-name')?.textContent; r.status = document.querySelector('.chip')?.innerText; r.list = rows(); r.pickerOpen = document.querySelector('#picker')?.open; r.error = document.querySelector('.picker-error')?.textContent;
      }
      return r; })()`, true);
    console.log('SELFTEST', JSON.stringify(out));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(app.isPackaged ? app.getPath('temp') : __dirname, 'hompero-selftest.png'), img.toPNG());
    app.quit();
  });
}

if (!process.env.HOMPERO_SELFTEST && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}
