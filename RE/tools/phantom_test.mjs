// 48V (R): reads page 1 byte 9, sets it on, reads back, sets it off again. BLE=1 for Bluetooth.
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
const close = await openPort(['--live']);
try {
  const link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null);
  link.editing = true;
  const p = await link.globalPage(1); console.log('page 1:', Buffer.from(p).toString('hex'), 'byte 9 =', p[9]);
  if (process.argv[2] === 'write') {
    console.log('on ->', (await link.writeSetting(1, 9, 1))[9]);
    await new Promise((r) => setTimeout(r, 1500));
    console.log('off ->', (await link.writeSetting(1, 9, 0))[9]);
  }
} finally { close(); }
