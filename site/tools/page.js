// Full-page screenshots of the landing: ..\windows\node_modules\.bin\electron tools\page.js <out-dir>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const out = process.argv.at(-1);
app.whenReady().then(async () => {
  for (const [name, w] of [['desktop', 1440], ['phone', 390]]) {
    const win = new BrowserWindow({ show: false, width: w, height: 900, useContentSize: true });
    await win.loadURL('http://localhost:8776/'); await new Promise((r) => setTimeout(r, 1500));
    await win.webContents.executeJavaScript('document.querySelectorAll("img[loading=lazy]").forEach((i) => { i.loading = "eager"; })');
    const h = await win.webContents.executeJavaScript('document.documentElement.scrollHeight');
    const sw = await win.webContents.executeJavaScript('document.documentElement.scrollWidth');
    const step = name === 'phone' ? 1600 : 1800;
    win.setContentSize(w, step);
    for (let y = 0, i = 0; y < h; y += step, i++) {
      await win.webContents.executeJavaScript(`window.scrollTo(0, ${y})`); await new Promise((r) => setTimeout(r, 900));
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(out, `landing_${name}_${i}.png`), img.resize({ width: Math.round(w * 0.6) }).toPNG());
    }
    console.log(name, 'height', h, 'scrollWidth', sw);
  }
  app.quit();
});
