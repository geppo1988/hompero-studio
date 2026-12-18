// node test/shim.test.mjs — checks android-shim.js against a fake native bridge (no Android needed):
// Web MIDI shapes, open/close/send, messages from the device, plug/unplug, Bluetooth connect, the Ampero name match.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const shimFile = new URL('../shim/android-shim.js', import.meta.url);
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

function setup({ midi = true } = {}) {
  const sent = [], calls = [];
  let portList = [
    { id: '7:i:0', name: 'Hotone Audio Ampero II Stage', manufacturer: 'Hotone Audio', type: 'input' },
    { id: '7:o:0', name: 'Hotone Audio Ampero II Stage', manufacturer: 'Hotone Audio', type: 'output' },
  ];
  const win = {};
  const native = {
    hasMidi: () => midi,
    ports: () => JSON.stringify(portList),
    open: (id, port) => { calls.push(['open', port]); setTimeout(() => win.__hompero.done(id, port.startsWith('9:') ? 'The MIDI port is in use by another app.' : null, null)); },
    close: (id, port) => { calls.push(['close', port]); setTimeout(() => win.__hompero.done(id, null, null)); },
    send: (port, data) => sent.push([port, [...Buffer.from(data, 'base64')]]),
    bleConnect: (id) => setTimeout(() => win.__hompero.done(id, null, {
      name: 'Ampero II Stage BT',
      input: { id: '12:i:0', name: 'Ampero II Stage BT', type: 'input' },
      output: { id: '12:o:0', name: 'Ampero II Stage BT', type: 'output' },
    })),
  };
  class Navigator {}
  const nav = new Navigator();
  const ctx = vm.createContext({ window: win, Navigator, navigator: nav, EventTarget, Event, DOMException, Promise, Map, Set, JSON, Uint8Array, btoa, atob, setTimeout, console, TypeError, String, Object, Array });
  win.HomperoAndroid = native;
  vm.runInContext(readFileSync(shimFile, 'utf8'), ctx);
  return { win, nav, sent, calls, setList: (l) => { portList = l; win.__hompero.ports(l); } };
}

const tick = () => new Promise((r) => setTimeout(r, 5));
let n = 0;
async function test(name, fn) { await fn(); n++; console.log(`ok ${name}`); }

await test('requestMIDIAccess gives Web MIDI maps with the Ampero ports', async () => {
  const { nav } = setup();
  const access = await nav.requestMIDIAccess({ sysex: true });
  assert.equal(access.sysexEnabled, true);
  const inputs = [...access.inputs.values()], outputs = [...access.outputs.values()];
  assert.equal(inputs.length, 1); assert.equal(outputs.length, 1);
  assert.match(inputs[0].name, /ampero|mp-?300/i); // what js/engine/device.js looks for
  assert.equal(inputs[0].state, 'connected'); assert.equal(inputs[0].connection, 'closed');
  assert.ok(inputs[0] instanceof EventTarget);
  // the same objects every time
  const again = await nav.requestMIDIAccess({ sysex: true });
  assert.equal(again.inputs.get('7:i:0'), access.inputs.get('7:i:0'));
});

await test('open, send, close', async () => {
  const { nav, sent, calls } = setup();
  const access = await nav.requestMIDIAccess({ sysex: true });
  const out = access.outputs.get('7:o:0');
  const states = [];
  out.addEventListener('statechange', (e) => states.push(e.port.connection));
  assert.equal(await out.open(), out);
  assert.equal(out.connection, 'open');
  out.send([0xf0, 0x01, 0x7f, 0xf7]);
  out.send(Uint8Array.of(0xb0, 7, 100));
  assert.deepEqual(sent, [['7:o:0', [0xf0, 1, 0x7f, 0xf7]], ['7:o:0', [0xb0, 7, 100]]]);
  await out.close();
  assert.equal(out.connection, 'closed');
  assert.deepEqual(states, ['open', 'closed']);
  assert.deepEqual(calls, [['open', '7:o:0'], ['close', '7:o:0']]);
  assert.throws(() => out.send([256]), TypeError);
});

await test('a large SysEx goes over the bridge unchanged', async () => {
  const { nav, sent } = setup();
  const out = (await nav.requestMIDIAccess({ sysex: true })).outputs.get('7:o:0');
  const big = new Uint8Array(70000).map((_, i) => (i === 0 ? 0xf0 : i === 69999 ? 0xf7 : i % 128));
  out.send(big);
  assert.deepEqual(sent[0][1], [...big]);
});

await test('messages from the device: one midimessage per message, data = Uint8Array', async () => {
  const { nav, win } = setup();
  const input = (await nav.requestMIDIAccess({ sysex: true })).inputs.get('7:i:0');
  await input.open();
  const got = [], viaHandler = [];
  input.addEventListener('midimessage', (e) => got.push(e.data));
  input.onmidimessage = (e) => viaHandler.push([...e.data]);
  win.__hompero.midi('7:i:0', [b64([0xf0, 0x00, 0x11, 0xf7]), b64([0xb0, 1, 2])]);
  assert.equal(got.length, 2);
  assert.ok(got[0] instanceof Uint8Array);
  assert.deepEqual([...got[0]], [0xf0, 0x00, 0x11, 0xf7]);
  assert.deepEqual(viaHandler, [[0xf0, 0, 0x11, 0xf7], [0xb0, 1, 2]]);
  win.__hompero.midi('99:i:0', [b64([1])]); // unknown port: ignored
});

await test('unplug and plug: statechange on ports and access, maps updated', async () => {
  const { nav, setList } = setup();
  const access = await nav.requestMIDIAccess({ sysex: true });
  const input = access.inputs.get('7:i:0');
  const portEvents = [], accessEvents = [];
  input.addEventListener('statechange', (e) => portEvents.push(e.port.state));
  access.onstatechange = (e) => accessEvents.push(`${e.port.id} ${e.port.state}`);
  setList([]);
  assert.equal(input.state, 'disconnected');
  assert.deepEqual(portEvents, ['disconnected']);
  assert.equal(access.inputs.size, 0);
  assert.equal(access.outputs.get('7:o:0'), undefined);
  setList([{ id: '8:i:0', name: 'Ampero II Stage', type: 'input' }, { id: '8:o:0', name: 'Ampero II Stage', type: 'output' }]);
  assert.equal(access.inputs.size, 1);
  assert.deepEqual(accessEvents, ['7:i:0 disconnected', '7:o:0 disconnected', '8:i:0 connected', '8:o:0 connected']);
  await assert.rejects(input.open(), (e) => e.name === 'InvalidStateError');
});

await test('a port in use: open rejects with the native message', async () => {
  const { nav, setList } = setup();
  const access = await nav.requestMIDIAccess({ sysex: true });
  setList([{ id: '9:o:0', name: 'Busy', type: 'output' }]);
  await assert.rejects(access.outputs.get('9:o:0').open(), /in use by another app/);
});

await test('HomperoBle.connect gives ports like Web MIDI', async () => {
  const { win, sent } = setup();
  const r = await win.HomperoBle.connect();
  assert.equal(r.name, 'Ampero II Stage BT');
  await r.input.open(); await r.output.open();
  r.output.send([0xf0, 0x7e, 0xf7]);
  assert.deepEqual(sent, [['12:o:0', [0xf0, 0x7e, 0xf7]]]);
  const got = [];
  r.input.addEventListener('midimessage', (e) => got.push([...e.data]));
  win.__hompero.midi('12:i:0', [b64([0xf0, 1, 0xf7])]);
  assert.deepEqual(got, [[0xf0, 1, 0xf7]]);
});

await test('Bluetooth errors become rejected promises with the message', async () => {
  const { win } = setup();
  win.HomperoAndroid.bleConnect = (id) => setTimeout(() => win.__hompero.done(id, 'Bluetooth is off. Switch it on and try again.', null));
  await assert.rejects(win.HomperoBle.connect(), (e) => e.constructor.name === 'Error' && e.message === 'Bluetooth is off. Switch it on and try again.');
});

await test('no MIDI on the device: NotSupportedError', async () => {
  const { nav } = setup({ midi: false });
  await assert.rejects(nav.requestMIDIAccess({ sysex: true }), (e) => e.name === 'NotSupportedError');
});

await tick();
console.log(`${n} tests passed`);
