// Which byte does each known command change? Sends one other value, finds the byte that moved, puts THAT byte back.
//   node setting_probe.mjs 1 2,3,6,7     page, bytes as listed in globals.js
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { settingMessage } from '../../app/js/globals.js';
const close = await openPort(['--live', '--settings']), page = +process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let link;
try {
  link = await StageLink.connect(() => {}); const was = await link.globalPage(page); link.editing = true;
  const send = async (at, v) => { await link.push([['s', settingMessage(page, at, v)]]); await wait(300); const n = await link.globalPage(page); return [...was].flatMap((x, i) => (x === n[i] ? [] : [i])); };
  for (const at of process.argv[3].split(',').map(Number)) {
    const seen = new Set();
    for (const v of [1, 0]) { // one of the two is a change whatever the present value is
      const moved = await send(at, v); moved.forEach((i) => seen.add(i));
      if (moved.length > 1) throw new Error(`several bytes moved: ${moved}`);
      if (moved.length) { const left = await send(at, was[moved[0]]); if (left.length) throw new Error(`byte ${left} is not back, it was ${left.map((i) => was[i])}`); }
    }
    console.log(`command ${(settingMessage(page, at, 0)[0]).toString(16)} moves byte ${[...seen]} (listed: ${at}), back to ${[...seen].map((i) => was[i])}`);
  }
} catch (e) { console.log('STOPPED:', e.message); } finally { link?.close(); close(); }
