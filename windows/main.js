// Hompero Studio for Windows: the web app's own files served from inside the app on http://localhost (no internet needed),
// shown in Electron's Chromium, which has Web MIDI (SysEx) and Web Bluetooth. Internet is used only for TONE3000.
const { app, BrowserWindow, session, dialog, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 47808; // fixed, so the TONE3000 return address stays the same: http://localhost:47808/t3k_callback.html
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

/** Web Bluetooth: Chromium asks the app to pick the device; a short scan, then the user's choice. */
function bluetoothChooser(win) {
  let pending = null;
  win.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    if (!pending) {
      pending = { callback, seen: new Map() };
      setTimeout(async () => {
        const { callback: cb, seen } = pending; pending = null;
        const list = [...seen.values()];
        if (!list.length) { cb(''); return; }
        if (list.length === 1) { cb(list[0].deviceId); return; }
        const { response } = await dialog.showMessageBox(win, { type: 'question', title: 'Bluetooth', message: 'Which pedal?',
          buttons: [...list.map((d) => d.deviceName || d.deviceId), 'Cancel'], cancelId: list.length });
        cb(response < list.length ? list[response].deviceId : '');
      }, 4000);
    }
    pending.callback = callback;
    for (const d of devices) pending.seen.set(d.deviceId, d);
  });
}

async function start() {
  try { await serve(); } catch (e) {
    dialog.showErrorBox('Hompero Studio', `Port ${PORT} is in use, maybe Hompero Studio is already open.\n\n${e.message}`);
    app.quit(); return;
  }
  permissions(session.defaultSession);
  const win = new BrowserWindow({ width: 1400, height: 900, minWidth: 380, minHeight: 600, backgroundColor: '#14151b', title: 'Hompero Studio',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  win.removeMenu();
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
  win.webContents.once('did-finish-load', async () => {
    await new Promise((r) => setTimeout(r, 2500));
    const out = await win.webContents.executeJavaScript(`(async () => {
      const r = {};
      try { const a = await navigator.requestMIDIAccess({ sysex: true }); r.midi = 'ok, ' + a.inputs.size + ' inputs: ' + [...a.inputs.values()].map((p) => p.name).join(', '); } catch (e) { r.midi = 'ERROR ' + e.message; }
      r.bluetooth = Boolean(navigator.bluetooth);
      r.info = (await (await fetch('data/effect_info.json')).json()) ? 'ok' : 'no';
      r.demo = document.querySelector('#patch-name')?.textContent;
      r.pictures = await Promise.all(['img/aco/jumbo.webp', 'fonts/Oswald.ttf', 'data/library.json'].map((u) => fetch(u).then((x) => x.status)));
      r.subtle = Boolean(crypto.subtle);
      if (${JSON.stringify(process.env.HOMPERO_SELFTEST)} === 'pedal') { // the real pedal: the Connect button, read only
        document.querySelector('[data-connect]').click();
        for (let i = 0; i < 40 && !document.body.classList.contains('connected') && !document.querySelector('#patch-name')?.textContent; i++) await new Promise((w) => setTimeout(w, 250));
        await new Promise((w) => setTimeout(w, 1500));
        r.pedal = { patch: document.querySelector('#patch-name')?.textContent, start: document.body.classList.contains('start'), toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent) };
      }
      return r; })()`);
    console.log('SELFTEST', JSON.stringify(out));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(app.isPackaged ? app.getPath('temp') : __dirname, 'hompero-selftest.png'), img.toPNG());
    app.quit();
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}
