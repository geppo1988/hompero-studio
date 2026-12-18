// Bluetooth LE MIDI (Web Bluetooth, Chrome / Edge) as a pair of Web-MIDI-like ports, so the same device code and the same
// guards work over Bluetooth. Same approach as the Sonicake CFW app (lib/device/transport_packages.dart, ble_framing.dart):
// GATT straight to the BLE-MIDI service, no pairing in the system, the browser's chooser opens from the Connect click.
// Packets follow the BLE-MIDI spec: [header][timestamp] F0 data… / [header] data… / [header] data… [timestamp] F7.
// Bluetooth is much slower than USB: fine for live edits, USB is better for backups and file uploads.

export const SERVICE = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
export const CHARACTERISTIC = '7772e5db-3868-4112-a1a9-f2669d106bf3';
const PACKET = 20; // bytes per write: the BLE minimum (MTU 23 - 3); Web Bluetooth cannot tell the real MTU
const HEADER = 0x80, STAMP = 0x80; // timestamp 0: the pedal does not need timing for SysEx

// The Android app has no Web Bluetooth in its WebView: it offers window.HomperoBle = {connect() -> {input, output, name}} instead,
// ports shaped like Web MIDI ports, backed by Android's own Bluetooth MIDI.
const nativeBle = () => (typeof window !== 'undefined' ? window.HomperoBle : null);
export const bleAvailable = () => Boolean(nativeBle()) || (typeof navigator !== 'undefined' && Boolean(navigator.bluetooth));

/** One SysEx message (F0 … F7) -> BLE-MIDI packets of at most `size` bytes. */
export function packSysex(msg, size = PACKET) {
  const out = [];
  let cur = [HEADER, STAMP, 0xf0];
  for (const b of msg.subarray(1, msg.length - 1)) {
    if (cur.length === size) { out.push(Uint8Array.from(cur)); cur = [HEADER]; } // continuation packets: header + data
    cur.push(b);
  }
  if (cur.length + 2 <= size) cur.push(STAMP, 0xf7); else { out.push(Uint8Array.from(cur)); cur = [HEADER, STAMP, 0xf7]; }
  out.push(Uint8Array.from(cur));
  return out;
}

/** Collects SysEx messages from BLE-MIDI packets; onMessage(Uint8Array F0…F7). Other MIDI is ignored. */
export class Unpacker {
  constructor(onMessage) { this.onMessage = onMessage; this.buf = null; }
  push(p) {
    for (let i = 1; i < p.length; i++) { // p[0] = header
      const b = p[i];
      if (b === 0xf0) { this.buf = [0xf0]; continue; }
      if (b === 0xf7) { if (this.buf) { this.buf.push(0xf7); this.onMessage(Uint8Array.from(this.buf)); } this.buf = null; continue; }
      if (b < 0x80) { this.buf?.push(b); continue; }
      // 0x80…0xFF other than F0/F7: a timestamp (before F0, F7 or a status byte), real-time or another status: skipped
    }
  }
}

/** The filters for a Bluetooth MIDI pedal: the standard BLE-MIDI service, or a Hotone name (some pedals do not advertise the service). */
export const BLE_REQUEST = { filters: [{ services: [SERVICE] }, { namePrefix: 'Ampero' }], optionalServices: [SERVICE] };

/** Asks the browser for a BLE-MIDI device (must run in a click) and returns {input, output, name, bluetooth} ports. */
export async function connectBle() {
  if (nativeBle()) return { ...(await nativeBle().connect()), bluetooth: true };
  if (!bleAvailable()) throw new Error('This browser has no Bluetooth. Use Chrome or Edge on a computer or on Android.');
  let device;
  try { device = await navigator.bluetooth.requestDevice(BLE_REQUEST); } catch (e) {
    if (e.name === 'NotFoundError') throw new Error('No Bluetooth pedal was chosen. Switch Bluetooth on at the pedal and try again.');
    throw e;
  }
  return openBle(device);
}

/** Opens the MIDI service of a chosen device: {input, output, name, bluetooth} ports. */
export async function openBle(device) {
  const server = await withTimeout(device.gatt.connect(), 20000, 'The pedal did not accept the Bluetooth connection.');
  const service = await withTimeout(server.getPrimaryService(SERVICE), 15000, 'The pedal has no MIDI over Bluetooth.');
  const ch = await service.getCharacteristic(CHARACTERISTIC);
  return blePorts(device, ch);
}

const withTimeout = (p, ms, text) => Promise.race([p, new Promise((_r, no) => setTimeout(() => no(new Error(text)), ms))]);

/** Port objects with the parts of MIDIInput / MIDIOutput that the device code uses. */
export function blePorts(device, ch) {
  const input = new EventTarget(), output = new EventTarget();
  let writing = Promise.resolve(), open = true;
  const unpack = new Unpacker((data) => input.dispatchEvent(Object.assign(new Event('midimessage'), { data })));
  const onValue = (e) => { const v = e.target.value; unpack.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); };
  const gone = () => {
    if (!open) return;
    open = false;
    for (const port of [input, output]) { port.state = 'disconnected'; port.dispatchEvent(Object.assign(new Event('statechange'), { port })); }
  };
  Object.assign(input, { name: device.name ?? 'Bluetooth MIDI', state: 'connected',
    async open() { ch.addEventListener('characteristicvaluechanged', onValue); await ch.startNotifications(); }, // listener first, then notifications
    async close() { ch.removeEventListener('characteristicvaluechanged', onValue); try { await ch.stopNotifications(); } catch { /* gone */ } } });
  Object.assign(output, { name: input.name, state: 'connected', async open() {},
    async close() { open = false; try { device.gatt.disconnect(); } catch { /* gone */ } },
    /** Queues the packets of one SysEx message; writes go one after another. */
    send(msg) {
      const packets = msg[0] === 0xf0 ? packSysex(Uint8Array.from(msg)) : [Uint8Array.of(HEADER, STAMP, ...msg)]; // SysEx, or one short message
      writing = writing.then(async () => { for (const p of packets) { if (!open) return; await (ch.writeValueWithoutResponse ? ch.writeValueWithoutResponse(p) : ch.writeValue(p)); } }).catch(gone);
    } });
  device.addEventListener('gattserverdisconnected', gone);
  return { input, output, name: input.name, bluetooth: true };
}
