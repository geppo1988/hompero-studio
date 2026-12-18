// Bluetooth MIDI framing and the port adapter, with a fake GATT characteristic.
import assert from 'node:assert/strict';
import { packSysex, Unpacker, blePorts } from '../js/ble.js';
import { encodeTransfer } from '../js/engine/protocol.js';

const got = [];
const un = new Unpacker((m) => got.push(m));
for (const len of [0, 1, 14, 15, 16, 17, 18, 19, 33, 200, 400]) {
  const msg = Uint8Array.from([0xf0, ...Array.from({ length: len }, (_, i) => (i * 37) & 0x7f), 0xf7]);
  for (const size of [20, 64, 512]) {
    const packets = packSysex(msg, size);
    for (const p of packets) { assert.ok(p.length <= size && p.length >= 2); assert.equal(p[0], 0x80); }
    assert.deepEqual([...packets[0].subarray(0, 3)], [0x80, 0x80, 0xf0]);
    const last = packets.at(-1); assert.deepEqual([...last.subarray(-2)], [0x80, 0xf7]);
    packets.forEach((p) => un.push(p));
    assert.deepEqual(got.pop(), msg, `round trip ${len}/${size}`);
  }
}
// a timestamp or real-time byte between packets does not break a message; a stray message without F0 is dropped
un.push(Uint8Array.of(0x80, 0x81, 0xf0, 1, 2)); un.push(Uint8Array.of(0x80, 3, 0x82, 0xf7));
assert.deepEqual([...got.pop()], [0xf0, 1, 2, 3, 0xf7]);
un.push(Uint8Array.of(0x80, 5, 6, 0x80, 0xf7)); assert.equal(got.length, 0);

// adapter: writes go out in order as packets; notifications come back as midimessage events
const writes = [], ch = new EventTarget(), dev = new EventTarget();
ch.writeValueWithoutResponse = async (p) => { await null; writes.push(p); };
ch.startNotifications = async () => {}; ch.stopNotifications = async () => {};
dev.name = 'Ampero II Stage'; dev.gatt = { disconnect() {} };
const { input, output } = blePorts(dev, ch);
await input.open(); await output.open();
const frames = encodeTransfer(0x05000002, new Uint8Array(300), 1);
frames.forEach((f) => output.send(f));
await new Promise((r) => setTimeout(r, 20));
const back = []; input.addEventListener('midimessage', (e) => back.push(e.data));
for (const p of writes) { const v = new DataView(p.buffer, p.byteOffset, p.byteLength); ch.value = v; ch.dispatchEvent(new Event('characteristicvaluechanged')); }
assert.equal(back.length, frames.length);
back.forEach((m, i) => assert.deepEqual(m, frames[i]));
let closed = 0; input.addEventListener('statechange', () => closed++);
dev.dispatchEvent(new Event('gattserverdisconnected')); assert.equal(closed, 1); assert.equal(input.state, 'disconnected');
// a plain control change (MODE = CC 28) goes out as one BLE-MIDI packet, not through the SysEx packer
{ const sent = []; const fake = { name: 'x', addEventListener() {}, gatt: { disconnect() {} } };
  const ch = { addEventListener() {}, async startNotifications() {}, async writeValueWithoutResponse(p) { sent.push([...p]); } };
  const { output } = blePorts(fake, ch); output.send([0xb0, 28, 127]); await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(sent, [[0x80, 0x80, 0xb0, 28, 127]]); }
// the device popup's error text: Bluetooth gets its own, honest message
const { failText } = await import('../js/device-picker.js');
assert.match(failText(new Error('timeout'), { bluetooth: true }), /Bluetooth.*CONTROL.*USB cable/s);
assert.match(failText(new Error('no answer'), {}), /Hotone software/);
assert.equal(failText(new Error('No Ampero MIDI port found.'), {}), 'No Ampero MIDI port found.');
console.log(`ble ok (${frames.length} frames -> ${writes.length} packets)`);
