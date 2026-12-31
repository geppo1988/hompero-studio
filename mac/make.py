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
s=cut(s,"/** Update notice","async function start()","""/** The Mac menu. Without an Edit menu, Cmd+C / Cmd+V do nothing on a Mac. Cmd+Z: the text field's own undo, else the page's Undo. */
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
s=sub(s,"  updates();\n","")
s=sub(s,"contextIsolation: true, sandbox: true }","contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false }")
s=sub(s,"  win.removeMenu();\n","  Menu.setApplicationMenu(menu(win));\n")
s=cut(s,"      if (mode === 'update')","      return r; })()","")
s=sub(s,"      r.subtle = Boolean(crypto.subtle);\n","      r.subtle = Boolean(crypto.subtle); r.platform = window.hompero.platform; r.updater = 'installUpdate' in window.hompero;\n")
(here/'main.js').write_text(s)
p=(win/'preload.js').read_text('utf-8-sig')
p=cut(p,"// What the page","const {","// What the page needs from the Mac app: the Bluetooth device list (app/js/device-picker.js). No update check: update.js only\n// knows 'windows' and Android, so with 'mac' it never contacts the site.\n")
p=sub(p,"platform: 'windows'","platform: 'mac'")
p=cut(p,"  version: ()","});\n","")
(here/'preload.js').write_text(p)
