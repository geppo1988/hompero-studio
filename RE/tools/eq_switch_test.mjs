// Global EQ main switch (0x00030001), outputs (0x00030003) and volume (field 30): flips each, reads page 3 back, then puts the old value back. BLE=1 for Bluetooth.
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { decodeEq } from '../../app/js/globals.js';
const close = await openPort(['--live']);
try {
  const link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null);
  link.editing = true;
  const was = decodeEq(await link.globalPage(3)).on ? 1 : 0;
  console.log('Global EQ before:', was ? 'on' : 'off');
  const p = await link.writeEqSwitch(1 - was); console.log('after switch:', decodeEq(p).on ? 'on' : 'off');
  await new Promise((r) => setTimeout(r, 3000));
  const q = await link.writeEqSwitch(was); console.log('back:', decodeEq(q).on ? 'on' : 'off');
  const e = decodeEq(await link.globalPage(3)); console.log('output', e.output, 'volume', e.volume);
  console.log('output ->', decodeEq(await link.writeEqOutput(e.output === 2 ? 1 : 2)).output); await new Promise((r) => setTimeout(r, 1000));
  console.log('output back ->', decodeEq(await link.writeEqOutput(e.output)).output);
  console.log('volume ->', decodeEq(await link.writeEq({ 30: e.volume === 40 ? 45 : 40 })).volume); await new Promise((r) => setTimeout(r, 1000));
  console.log('volume back ->', decodeEq(await link.writeEq({ 30: e.volume })).volume);
} finally { close(); }
