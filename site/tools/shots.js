// Screenshots of the demo for the landing page. Run: ..\windows\node_modules\.bin\electron tools\shots.js  (app served on :8775)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const OUT = path.join(__dirname, '..', 'img');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clickText = (sel, text) => `(() => { const el = [...document.querySelectorAll('${sel}')].find((e) => e.textContent.trim().includes(${JSON.stringify(text)})); el?.click(); return Boolean(el); })()`;

async function shot(win, name, steps = []) {
  for (const s of steps) { if (typeof s === 'number') await wait(s); else console.log('step ->', await win.webContents.executeJavaScript(s)); }
  await wait(900);
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
  console.log('shot', name, img.getSize());
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, useContentSize: true, backgroundColor: '#14151b', webPreferences: { offscreen: false } });
  const load = async (q = '?demo') => { await win.loadURL('http://localhost:8775/' + q); await wait(2500); };
  await load();
  await shot(win, 'patch');
  await shot(win, 'picker', [`document.querySelector('[aria-label^="A4 AMP"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, 700, `(document.querySelector('[title="Choose another effect"]') ?? [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Choose another effect' || b.title === 'Choose another effect'))?.click()`, 3500]);
  await load(); await shot(win, 'settings', [`document.querySelector('button[data-tab=settings]').click()`, 3000, `document.body.dataset.tab`]);
  await load(); await shot(win, 'files', [`document.querySelector('button[data-tab=files]').click()`, 800]);
  await load(''); await shot(win, 'start');
  win.setContentSize(390, 844); await load(); await shot(win, 'phone');
  app.quit();
});
