// Hompero Studio for Windows: the web app's own files served from inside the app on http://localhost (no internet needed),
// shown in Electron's Chromium, which has Web MIDI (SysEx) and Web Bluetooth. Internet is used only for TONE3000.
const { app, BrowserWindow, session, dialog, shell, ipcMain, net } = require('electron');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { agentHost } = require('./agent/host.js');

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

/** Update notice (app/js/update.js): the version, then download the setup from the GitHub release, check it, start it, quit. */
function updates() {
  ipcMain.handle('hompero:version', () => require('./package.json').version); // not app.getVersion(): unpacked runs give Electron's
  ipcMain.handle('hompero:install', async (event, { url, name, bytes, sha256 }) => {
    // only setups of this project's releases, checked against the size and sha256 of the site's feed
    if (!/^https:\/\/github\.com\/geppo1988\/hompero-studio\/releases\/download\/v[\d.]+\/HomperoStudio-Setup-[\d.]+\.exe$/.test(url)) throw new Error('not a Hompero Studio setup');
    if (!/^[0-9a-f]{64}$/.test(sha256 ?? '') || !(bytes > 0)) throw new Error('the website gives no checksum for this file');
    const res = await net.fetch(url);
    if (!res.ok) throw new Error(`download failed (${res.status})`);
    const hash = crypto.createHash('sha256'), parts = []; let got = 0;
    for await (const chunk of res.body) {
      parts.push(chunk); hash.update(chunk); got += chunk.length;
      if (got > bytes) throw new Error('the file is larger than announced');
      event.sender.send('hompero:progress', got / bytes);
    }
    if (got !== bytes || hash.digest('hex') !== sha256) throw new Error('the file does not match the checksum: not installed');
    const file = path.join(app.getPath('temp'), path.basename(name));
    fs.writeFileSync(file, Buffer.concat(parts.map((c) => Buffer.from(c))));
    if (process.env.HOMPERO_UPDATE_DRYRUN) { console.log('UPDATE ready (dry run):', file, got); return file; }
    spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 500);
    return file;
  });
}

async function start() {
  try { await serve(); } catch (e) {
    dialog.showErrorBox('Hompero Studio', `Port ${PORT} is in use, maybe Hompero Studio is already open.\n\n${e.message}`);
    app.quit(); return;
  }
  permissions(session.defaultSession);
  updates();
  const win = new BrowserWindow({ width: 1400, height: 900, minWidth: 380, minHeight: 600, backgroundColor: '#14151b', title: 'Hompero Studio',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  win.removeMenu();
  bluetoothChooser(win);
  agentHost(win, ORIGIN); // Agent access: off until the user switches it on in the app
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
      r.subtle = Boolean(crypto.subtle);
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
      if (mode === 'update') { // the update path with the published setup, in dry run (main.js does not start it)
        r.version = await window.hompero.version(); let last = 0;
        const rel = { url: 'https://github.com/geppo1988/hompero-studio/releases/download/v0.1.0/HomperoStage-Setup-0.1.0.exe'.replace('HomperoStage', 'HomperoStudio'), name: 'HomperoStudio-Setup-0.1.0.exe', bytes: 128138070, sha256: 'f3606e2d493b60a55c5dbc33facff377ea003a9e02de7e8b5056fa06473f4073' };
        try { r.update = await window.hompero.installUpdate(rel, (p) => { last = p; }); r.progress = last; } catch (e) { r.update = 'ERROR ' + e.message; }
        try { await window.hompero.installUpdate({ ...rel, sha256: '0'.repeat(64) }, () => {}); r.badSha = 'ACCEPTED (wrong)'; } catch (e) { r.badSha = 'refused: ' + e.message; }
        try { await window.hompero.installUpdate({ ...rel, url: 'https://example.com/x.exe' }, () => {}); r.badUrl = 'ACCEPTED (wrong)'; } catch (e) { r.badUrl = 'refused: ' + e.message; }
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
