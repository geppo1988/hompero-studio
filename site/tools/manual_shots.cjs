// Screenshots of the demo for the user manual (site/manual/img). App served on :8775.
// Run: node site/tools/manual_shots.cjs <out dir> [playwright module path]
const { chromium } = require(process.argv[3] || 'playwright');
const out = process.argv[2];
const W = 1366, H = 820;
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const page = async (q = '?demo', w = W, h = H) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1.25, ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) });
    p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto('http://localhost:8775/' + q, { waitUntil: 'networkidle' }); await p.waitForTimeout(600); return p;
  };
  const shot = async (p, name, el) => { await p.waitForTimeout(500); await (el ? p.locator(el).first().screenshot({ path: `${out}/${name}.png` }) : p.screenshot({ path: `${out}/${name}.png` })); console.log('shot', name); };
  const clip = async (p, name, sels, pad = 8) => {
    const boxes = []; for (const s of sels) boxes.push(await p.locator(s).first().boundingBox());
    const x = Math.max(0, Math.min(...boxes.map((r) => r.x)) - pad), y = Math.max(0, Math.min(...boxes.map((r) => r.y)) - pad);
    const x2 = Math.max(...boxes.map((r) => r.x + r.width)) + pad, y2 = Math.max(...boxes.map((r) => r.y + r.height)) + pad;
    await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png`, clip: { x, y, width: x2 - x, height: y2 - y } }); console.log('shot', name);
  };
  let p; const ONLY = process.argv[4]; const want = (n) => !ONLY || ONLY.split(',').includes(n);
  if (want('a')) {
  p = await page('');
  await shot(p, 'start'); await p.close();

  p = await page();
  await shot(p, 'patch');
  await p.click('#chain [data-key="block:3"]'); await p.waitForTimeout(300);
  await clip(p, 'block', ['.stage-view', '#detail']);
  await p.click('#chain [data-key="block:3"]', { button: 'right' });
  await clip(p, 'block_menu', ['#chain', '.row-menu']);
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(200);
  await p.click('#detail .title.pick'); await p.waitForTimeout(1500);
  await shot(p, 'picker'); await p.keyboard.press('Escape'); await p.close();

  p = await page();
  await p.click('#copy-scene'); await p.waitForTimeout(500); await shot(p, 'copy_scene', '#sheet'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('#scenes button:nth-child(2)', { button: 'right' }); await clip(p, 'scene_menu', ['#scenes', '.row-menu']); await p.mouse.click(5, 5);
  await p.click('#compare'); await p.waitForTimeout(500); await shot(p, 'compare', '#sheet'); await p.close();

  }
  p = await page();
  await p.click('#patches li:nth-child(2)', { button: 'right' }).catch(() => {});
  const row = p.locator('#patches .prow').nth(1); await row.click({ button: 'right' }); await clip(p, 'patch_menu', ['#side-patches', '.row-menu']); await p.mouse.click(700, 5);
  await p.click('#chip'); await p.waitForTimeout(400); await clip(p, 'main_menu', ['#chip', '#menu']); await p.keyboard.press('Escape'); await p.close();

  p = await page();
  await p.locator('#floor .job').nth(4).click(); await p.waitForTimeout(300); await clip(p, 'footswitch', ['#detail', '.pedal']);
  await p.locator('#exp .exp .job').first().click(); await p.waitForTimeout(300);
  const add = () => p.locator('#detail .target.add select');
  const pickOpt = async (re) => add().selectOption({ label: (await add().locator('option').allTextContents()).find((o) => re.test(o)) });
  await pickOpt(/Patch volume/); await p.waitForTimeout(300); await pickOpt(/Green Drive: Gain/); await p.waitForTimeout(300);
  await clip(p, 'exp', ['#detail', '#exp']); await p.close();

  p = await page(); await p.click('button[data-tab=settings]'); await p.waitForTimeout(1500); await shot(p, 'settings');
  await p.getByText('Footswitches and pedals', { exact: true }).first().click(); await p.waitForTimeout(800); await shot(p, 'settings_pedals');
  await p.close();
  p = await page(); await p.click('button[data-tab=files]'); await p.waitForTimeout(800); await shot(p, 'files'); await p.close();

  if (want('c')) {
    p = await page();
    await p.click('#reorder'); await p.waitForTimeout(200);
    const drag = async (a, z) => { const A = await p.locator(a).boundingBox(), B = await p.locator(z).boundingBox(); await p.mouse.move(A.x + 60, A.y + A.height / 2); await p.mouse.down(); await p.mouse.move(A.x + 70, A.y + 20, { steps: 4 }); await p.mouse.move(B.x + 60, B.y + B.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(200); };
    await drag('#patches .prow[data-place="0"]', '#patches .prow[data-place="3"]');
    await p.mouse.move(700, 400);
    await p.screenshot({ path: `${out}/reorder.png`, clip: { x: 0, y: 0, width: 560, height: 800 } }); console.log('shot reorder');
    await p.locator('.ro-seg button', { hasText: 'Banks' }).click(); await drag('#patches .bank[data-bank="0"]', '#patches .bank[data-bank="2"]');
    await p.locator('.ro-act .primary').click(); await p.waitForTimeout(400); await shot(p, 'reorder_confirm', '#sheet'); await p.close();
    p = await page();
    await p.locator('#patches .prow').nth(7).click({ button: 'right' }); await p.waitForTimeout(200);
    await clip(p, 'patch_menu', ['#side-patches', '.row-menu']);
    const fc = p.waitForEvent('filechooser'); await p.locator('.row-menu button', { hasText: 'Put a .prst' }).click();
    await (await fc).setFiles(process.argv[5]); await p.waitForTimeout(500); await shot(p, 'import', '#sheet'); await p.keyboard.press('Escape');
    await p.click('#chip'); await p.waitForTimeout(400); await clip(p, 'main_menu', ['#chip', '#menu']); await p.close();
    await b.close(); return;
  }
  p = await page('?demo', 390, 844); await shot(p, 'phone_chain'); await p.click('button[data-tab=pedal]'); await p.waitForTimeout(400); await shot(p, 'phone_pedal'); await p.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
