// The app's side of Agent access: starts and stops the server for the page, keeps the key, reads patch files and keeps safety copies.
const { app, clipboard, ipcMain, powerSaveBlocker, shell } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createServer } = require('./server.js');

const PORT = Number(process.env.HOMPERO_AGENT_PORT) || 47810;
const TYPES = new Set(['.prst', '.zip', '.nam', '.namb', '.wav']); // nothing else is ever read for an agent
const MAX_FILE = 64 * 1024 * 1024, MAX_FILES = 300, WAIT = 55000;

/** win = the app window, origin = the address of the page: only that page may use this (the TONE3000 window may not). */
function agentHost(win, origin) {
  const dir = app.getPath('userData'), file = path.join(dir, 'agent.json'), copies = path.join(dir, 'Agent safety copies'), given = path.join(dir, 'Agent files');
  const handle = (name, fn) => ipcMain.handle(`hompero:agent-${name}`, (event, ...a) => {
    let from = ''; try { from = new URL(event.senderFrame.url).origin; } catch { /* no address: refused */ }
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || from !== origin) throw new Error('not allowed');
    return fn(...a);
  });
  // ---- the key: made once, readable by this user only
  let state = { key: '', port: PORT, on: false };
  const keep = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file}.new`, JSON.stringify(state), { mode: 0o600 }); fs.renameSync(`${file}.new`, file); };
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (/^[\w-]{43}$/.test(s.key)) state.key = s.key; } catch { /* the first time */ }
  if (!state.key) state.key = crypto.randomBytes(32).toString('base64url');

  // ---- calls: to the page and back
  let server = null, count = 0; const open = new Map();
  const call = (name, args, client, signal) => new Promise((ok) => {
    const id = ++count, end = (r) => { if (!open.delete(id)) return; clearTimeout(timer); ok(r); };
    const timer = setTimeout(() => { if (!win.isDestroyed()) win.webContents.send('hompero:agent-cancel', id); end({ text: 'The app took too long to answer. Call get_status to see what it is doing.', isError: true }); }, WAIT);
    open.set(id, end);
    signal.addEventListener('abort', () => { if (open.has(id) && !win.isDestroyed()) win.webContents.send('hompero:agent-cancel', id); end({ text: 'cancelled', isError: true }); });
    win.webContents.send('hompero:agent-call', { id, name, args, client });
  });
  const stop = async () => { const s = server; server = null; state.on = false; keep(); for (const end of [...open.values()]) end({ text: 'Agent access was switched off in the app.', isError: true }); await s?.close(); };

  handle('info', () => ({ on: Boolean(server), port: PORT, key: state.key, platform: process.platform }));
  handle('start', async ({ tools, instructions }) => {
    if (server) return;
    const s = createServer({ port: PORT, key: () => state.key, mcp: { info: { name: 'hompero-studio', version: require('../package.json').version }, tools, instructions, call } });
    await s.listen(); server = s; state.on = true; keep();
  });
  handle('stop', stop);
  handle('result', (id, r) => open.get(id)?.({ text: String(r.text), isError: Boolean(r.isError) }));
  handle('new-key', () => { state.key = crypto.randomBytes(32).toString('base64url'); keep(); return state.key; });
  handle('copy', (t) => clipboard.writeText(String(t)));
  handle('attention', () => { if (win.isFocused()) return; if (process.platform === 'darwin') { const id = app.dock.bounce('critical'); win.once('focus', () => app.dock.cancelBounce(id)); } else { win.flashFrame(true); win.once('focus', () => win.flashFrame(false)); } });

  let block = null; const awake = (on) => { if (block !== null) { powerSaveBlocker.stop(block); block = null; } if (on) block = powerSaveBlocker.start('prevent-app-suspension'); }; // while a job runs
  handle('awake', (on) => awake(Boolean(on)));

  // ---- files
  handle('read-files', async (paths) => {
    const out = []; let size = 0;
    const one = async (p, inside) => {
      const real = await fsp.realpath(p).catch(() => { throw new Error(`${p}: not found, or the system does not let the app read it`); }), s = await fsp.stat(real);
      if (s.isDirectory()) {
        if (inside > 4) return;
        for (const n of (await fsp.readdir(real)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
          if (n.startsWith('.') || n === '__MACOSX') continue;
          const q = path.join(real, n), t = await fsp.lstat(q);
          if (t.isDirectory()) await one(q, inside + 1); else if (t.isFile() && path.extname(n).toLowerCase() === '.prst') await one(q, inside + 1); // from a folder: patch files only
        }
        return;
      }
      if (!s.isFile() || !TYPES.has(path.extname(real).toLowerCase())) throw new Error(`${p}: only .prst, .zip, .nam, .namb and .wav files can be used`);
      size += s.size;
      if (s.size > MAX_FILE || size > 2 * MAX_FILE) throw new Error(`${p}: too large`);
      if (out.length >= MAX_FILES) throw new Error(`more than ${MAX_FILES} files`);
      out.push({ name: path.basename(p), data: new Uint8Array(await fsp.readFile(real)) });
    };
    for (const x of paths) {
      const p = String(x).replace(/^~(?=$|[\\/])/, os.homedir());
      if (!path.isAbsolute(p)) throw new Error(`${p}: give the full path`);
      await one(path.normalize(p), 0);
    }
    return out;
  });
  handle('save', async (kind, name, data) => { // always a new file, always in the app's own folder
    const to = kind === 'copy' ? copies : given, base = path.basename(String(name)).replace(/[^\w .()+-]/g, '_').replace(/^\.+/, '_'), ext = path.extname(base);
    if (!['.zip', '.prst'].includes(ext)) throw new Error('unexpected file name');
    await fsp.mkdir(to, { recursive: true });
    for (let k = 1; ; k++) {
      const p = path.join(to, k === 1 ? base : `${base.slice(0, -ext.length)} (${k})${ext}`);
      try { await fsp.writeFile(p, Buffer.from(data), { flag: 'wx' }); return p; } catch (e) { if (e.code !== 'EEXIST' || k > 99) throw e; }
    }
  });
  handle('show-folder', async (kind) => { const p = kind === 'copy' ? copies : given; await fsp.mkdir(p, { recursive: true }); return shell.openPath(p); });
  /** Hands the extension to Claude Desktop, which asks the user before it installs anything. */
  handle('install-extension', async () => {
    const p = path.join(dir, 'Hompero Studio.mcpb'); await fsp.writeFile(p, await fsp.readFile(path.join(__dirname, 'hompero.mcpb')));
    const why = await shell.openPath(p); if (why) shell.showItemInFolder(p); return why;
  });
  win.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { awake(false); if (server) stop(); } }); // a reloaded page starts with access off
  win.webContents.on('render-process-gone', () => { awake(false); if (server) stop(); });
  app.on('will-quit', () => { if (state.on) { state.on = false; try { keep(); } catch { /* closing anyway */ } } });
}

module.exports = { agentHost };
