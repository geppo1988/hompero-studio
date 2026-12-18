// Tries every writable setting on the pedal: one value at a time, the whole page is read back, then the owner's value is put back.
//   node settings_test.mjs [quiet|sound|eq]   quiet = display and controls, sound = inputs and outputs, eq = Global EQ
// The first surprise stops the test; the original value is sent again. No patch is opened or changed.
import { writeFileSync, mkdirSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { patchLabel } from '../../app/js/stage.js';
import { decodeEq, EQ_LIMITS, eqKind, settingValue } from '../../app/js/globals.js';

const JOBS = { quiet: [[8, 3, 1], [8, 0, 1], [8, 1, 1], [7, 15, 1], [7, 2, [18, 38, 41]], [7, 3, [18, 13, 41]], [7, 0, 2], [7, 1, 2]],
  sound: [[2, 5, 4], [1, 11, 1], [1, 0, 2], [1, 1, 2], [1, 7, 2], [1, 6, 2], [1, 10, 2], [1, 15, 3], [1, 16, 3], [1, 8, 1], [1, 2, 1], [1, 3, 1]], eq: [],
  // From the Hotone app (2026-12-18). MIDI IN SOURCE: only values that keep the link (USB Only over USB, BT Only over Bluetooth).
  hotone: [[8, 12, 1], [8, 5, [3]], [8, 6, [0]], [8, 9, [60]], [8, 10, [1]], [7, 4, [18]], [7, 5, [18]], [7, 6, [18]], [7, 7, [18]],
    [2, 0, [-6]], [2, 1, [-6]], [2, 2, [-6]], [2, 3, [-6]], [2, 4, [-6]], [2, 6, [2]], [2, 7, [2]],
    [6, 1, [0]], [6, 2, [1]], [6, 8, [2]], [6, 5, [1]], [6, 6, [1]], [6, 7, [0]], [6, 0, process.env.BLE ? [1] : [2]]],
  phantom: [[1, 9, 1]] };
const what = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!JOBS[what]) throw new Error('say quiet, sound, eq, hotone or phantom');
// Page 7, bytes 8-11 change by themselves (page_watch.mjs).
const diff = (a, b, page) => [...a].flatMap((v, i) => (v === b[i] || (page === 7 && i > 7 && i < 12) ? [] : [`${i}:${v}>${b[i]}`])), PAGES = [1, 2, 3, 6, 7, 8, 10];
const close = await openPort(['--live', '--settings']);
let link, undo = null;
try {
  link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null); console.log('patch', patchLabel(link.index));
  link.dev.addEventListener('notify', (e) => { if (![0x03000006, 0x03000007].includes(e.detail.cmd)) console.log(`      pushed ${e.detail.cmd.toString(16)} ${Buffer.from(e.detail.payload).toString('hex').slice(0, 40)}`); });
  const before = {}; for (const n of PAGES) { before[n] = await link.globalPage(n); await wait(60); }
  mkdirSync(new URL('../../backups/edits/', import.meta.url), { recursive: true });
  writeFileSync(new URL(`../../backups/edits/settings_before_${what}_${Date.now()}.json`, import.meta.url), JSON.stringify(Object.fromEntries(PAGES.map((n) => [n, Buffer.from(before[n]).toString('hex')]))));
  link.editing = true;
  for (const [page, at, max] of JOBS[what]) {
    const orig = settingValue(page, at, before[page][at]), tried = [];
    const set = async (v) => { const now = await link.writeSetting(page, at, v), d = diff(before[page], now, page).filter((x) => !x.startsWith(`${at}:`)); if (d.length) throw new Error(`page ${page}: other bytes changed ${d.join(' ')}`); tried.push(v); await wait(150); };
    undo = () => link.writeSetting(page, at, orig);
    for (const v of Array.isArray(max) ? max : Array.from({ length: max + 1 }, (_, i) => i)) if (v !== orig) await set(v);
    await set(orig); undo = null; console.log(`ok  page ${page} byte ${at}: ${tried.slice(0, -1).join(', ')} and back to ${orig}`);
  }
  if (what === 'eq') {
    const d = new DataView(before[3].buffer, before[3].byteOffset, before[3].byteLength);
    for (let i = 0; i < 30; i++) {
      const orig = d.getFloat32(4 * (i + 1), true), k = eqKind(i), [lo, hi] = EQ_LIMITS[k], v = k === 'on' ? 1 - orig : k === 'freq' ? Math.min(hi, Math.max(lo, orig === hi ? 19000 : Math.round(orig * 1.02))) : k === 'q' ? +(orig * 1.05).toFixed(2) : orig + 1;
      undo = () => link.writeEq({ [i]: orig });
      const at = 4 * (i + 1), outside = (p) => diff(before[3], p).filter((x) => +x.split(':')[0] < at || +x.split(':')[0] > at + 3);
      let o = outside(await link.writeEq({ [i]: v })); await wait(80); const back = await link.writeEq({ [i]: orig }); undo = null; o = o.concat(diff(before[3], back));
      if (o.length) throw new Error(`EQ field ${i}: ${o.join(' ')}`);
      console.log(`ok  EQ ${i} ${k}: ${v.toFixed(2)} and back to ${orig.toFixed(2)}`); await wait(80);
    }
  }
  let all = true; for (const n of PAGES) { const x = diff(before[n], await link.globalPage(n), n); if (x.length) { all = false; console.log(`page ${n} differs at the end: ${x.join(' ')}`); } await wait(60); }
  console.log(all ? 'all settings are the same as before the test' : 'CHECK THE SETTINGS ABOVE', '| patch', patchLabel(await link.currentIndex()));
} catch (e) {
  console.log('STOPPED:', e.message);
  if (undo) try { await wait(500); await undo(); console.log('the original value is back'); } catch (x) { console.log('THE ORIGINAL VALUE IS NOT BACK:', x.message); }
} finally { link?.close(); close(); }
