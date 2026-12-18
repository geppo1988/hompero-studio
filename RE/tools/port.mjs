// Gives Node the MIDI port of the pedal through midi_bridge.py, as navigator.requestMIDIAccess. args = ['--live'] lets edit-buffer commands pass.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export async function openPort(args = []) {
const py = spawn('python', [fileURLToPath(new URL('midi_bridge.py', import.meta.url)), ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
const port = (extra) => Object.assign(new EventTarget(), { name: 'Ampero II Stage MIDI', state: 'connected', open: async () => {}, close: async () => {} }, extra);
const input = port({}), output = port({ send: (f) => py.stdin.write(`${Buffer.from(f).toString('hex')}\n`) });
await new Promise((ok, no) => {
  py.on('exit', (c) => no(new Error(`bridge closed (${c})`)));
  createInterface({ input: py.stdout }).on('line', (l) => { if (l.startsWith('ready')) ok(); else if (/^f0/.test(l)) input.dispatchEvent(Object.assign(new Event('midimessage'), { data: Uint8Array.from(Buffer.from(l, 'hex')) })); else console.log(l); });
});
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { requestMIDIAccess: async () => ({ inputs: new Map([['i', input]]), outputs: new Map([['o', output]]) }) } });
return () => { py.removeAllListeners('exit'); py.stdin.end(); setTimeout(() => process.exit(), 800); };
}
