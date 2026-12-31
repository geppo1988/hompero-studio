"""Derives mac/main.js and mac/preload.js from windows/ (each replacement must match exactly once)."""
import pathlib
here=pathlib.Path(__file__).resolve().parent; win=here.parent/'windows'
def sub(s,a,b):
    assert s.count(a)==1,(s.count(a),a[:70]); return s.replace(a,b)
def cut(s,a,b,new):
    i=s.index(a); j=s.index(b,i); assert s.count(a)==1; return s[:i]+new+s[j:]
s=(win/'main.js').read_text('utf-8-sig')
s=sub(s,"Hompero Studio for Windows:","Hompero Studio for Mac (derived from windows/main.js by make.py):")
s=sub(s,"const { app, BrowserWindow, session, dialog, shell, ipcMain, net } = require('electron');\nconst crypto = require('node:crypto');\nconst { spawn } = require('node:child_process');\n",
"const { app, BrowserWindow, Menu, session, dialog, shell, ipcMain } = require('electron');\n")
s=cut(s,"/** Update notice","async function start()","""/** Update notice (app/js/update.js): the version and the processor, to name the right .dmg. The browser downloads it.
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

""")
s=sub(s,"  updates();\n","  about();\n")
s=sub(s,"contextIsolation: true, sandbox: true }","contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false }")
s=sub(s,"  win.removeMenu();\n","  Menu.setApplicationMenu(menu(win));\n")
s=cut(s,"      if (mode === 'update')","      return r; })()","")
s=sub(s,"      r.subtle = Boolean(crypto.subtle);\n","      r.subtle = Boolean(crypto.subtle); r.platform = window.hompero.platform; r.version = await window.hompero.version(); r.arch = await window.hompero.arch();\n")
(here/'main.js').write_bytes(s.encode())
p=(win/'preload.js').read_text('utf-8-sig')
p=cut(p,"// What the page","const {","// What the page needs from the Mac app: the Bluetooth device list (app/js/device-picker.js), the app's version and\n// the processor (app/js/update.js: the update notice names the right .dmg, the browser downloads it).\n")
p=sub(p,"platform: 'windows'","platform: 'mac'")
p=cut(p,"  /** r = a release","});\n","  arch: () => ipcRenderer.invoke('hompero:arch'),\n")
(here/'preload.js').write_bytes(p.encode())
