// Gives Node the MIDI port of the pedal through midi_bridge.py, as navigator.requestMIDIAccess. args = ['--live'] lets edit-buffer commands pass.
// BLE=1 in the environment: the Stage over Bluetooth instead (ble_bridge.py, BLE-MIDI framing of app/js/ble.js); the ports
// are then also in globalThis.blePorts ({input, output, bluetooth: true}) for StageLink.connect.
import { packSysex, Unpacker } from '../../app/js/ble.js';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export async function openPort(args = []) {
const ble = Boolean(process.env.BLE);
const py = spawn('python', ble ? [fileURLToPath(new URL('ble_bridge.py', import.meta.url))] : [fileURLToPath(new URL('midi_bridge.py', import.meta.url)), ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
const port = (extra) => Object.assign(new EventTarget(), { name: 'Ampero II Stage MIDI', state: 'connected', open: async () => {}, close: async () => {} }, extra);
const input = port({}), hex = (b) => `${Buffer.from(b).toString('hex')}\n`;
const output = port({ send: (f) => { if (ble) for (const p of packSysex(Uint8Array.from(f))) py.stdin.write(hex(p)); else py.stdin.write(hex(f)); } });
const unpack = new Unpacker((data) => input.dispatchEvent(Object.assign(new Event('midimessage'), { data })));
await new Promise((ok, no) => {
  py.on('exit', (c) => no(new Error(`bridge closed (${c})`)));
  createInterface({ input: py.stdout }).on('line', (l) => { if (l.startsWith('ready')) ok(); else if (l[0] === 'p') unpack.push(Uint8Array.from(Buffer.from(l.slice(1), 'hex'))); else if (/^f0/.test(l)) input.dispatchEvent(Object.assign(new Event('midimessage'), { data: Uint8Array.from(Buffer.from(l, 'hex')) })); else console.log(l); });
});
if (ble) globalThis.blePorts = { input, output, name: 'Ampero II Stage BLE', bluetooth: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { requestMIDIAccess: async () => ({ inputs: new Map([['i', input]]), outputs: new Map([['o', output]]) }) } });
return () => { py.removeAllListeners('exit'); py.stdin.end(); setTimeout(() => process.exit(), 800); };
}
