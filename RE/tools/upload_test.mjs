// First NAM + IR upload to a real Stage, as the app does it (StageLink.uploadFile). The active patch is not touched.
//   node upload_test.mjs <NAM slot 1-30> <IR slot 1-50>     (BLE=1 for Bluetooth)
// Files: red01.namb and ir_normalized.wav, the fixtures of jpfaria/hotone-ampero-2 (MIT) that match the Hotone editor's
// own uploads byte for byte. Names on the pedal: "HS NAM test", "HS IR test".
import { readFileSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { wavToIr } from '../../app/js/engine/irwav.js';

const nam = +process.argv[2] - 1, ir = +process.argv[3] - 1;
if (!(nam >= 0 && nam < 30 && ir >= 0 && ir < 50)) throw new Error('give a NAM slot 1-30 and an IR slot 1-50');
const fx = (f) => new Uint8Array(readFileSync(new URL(`../../app/test/fixtures/${f}`, import.meta.url)));
const close = await openPort(['--live']);
try {
  const link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null);
  link.editing = true;
  console.log(`connected ${link.bluetooth ? 'over Bluetooth' : 'over USB'}, firmware ${link.dev.firmware}`);
  const n0 = await link.namNames(), i0 = await link.irNames();
  console.log(`NAM slot ${nam + 1} before: "${n0[nam] || 'empty'}", IR slot ${ir + 1} before: "${i0[ir]}"`);
  if (n0[nam]) throw new Error('that NAM slot is not empty: pick another');
  let t = performance.now();
  await link.uploadFile('nam', nam, 'HS NAM test', fx('red01.namb'));
  console.log(`NAM ok in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  t = performance.now();
  await link.uploadFile('ir', ir, 'HS IR test', wavToIr(fx('ir_normalized.wav')).samples);
  console.log(`IR ok in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  console.log('NAM list now:', (await link.namNames()).map((x, i) => x && `${i + 1}:${x}`).filter(Boolean).join(', '));
  console.log(`IR slot ${ir + 1} now: "${(await link.irNames())[ir]}"`);
} finally { close(); }
