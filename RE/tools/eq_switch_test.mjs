// Global EQ main switch (0x00030001): flips it, reads page 3 back, then puts the old value back. BLE=1 for Bluetooth.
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
} finally { close(); }
