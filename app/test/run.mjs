// node test/run.mjs : decoder, routing, demo, backup and read-only checks. Real pedal images in test/fixtures (from jpfaria/hotone-ampero-2, MIT).
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as S from '../js/stage.js';
import { setLibrary, effect, allEffects } from '../js/library.js';
import { PatchEditor } from '../js/edit.js';
import { DemoLink, BackupLink } from '../js/demo.js';
import { makeBackup } from '../js/backup.js';
import { StageLink } from '../js/link.js';
import { AmperoDevice } from '../js/engine/device.js';
import { encodeTransfer, presetInfo, u32le } from '../js/engine/protocol.js';
import { GET } from '../js/link.js';
import { decompress } from '../js/engine/lzo1x.js';
import { decodePrst } from '../js/engine/prst.js';
import { readZip } from '../js/engine/zip.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const lib = JSON.parse(readFileSync(at('../data/library.json'), 'utf8'));
setLibrary(lib);

const FX = './fixtures/';
if (existsSync(at(FX))) {
  const load = (f) => { const b = new Uint8Array(readFileSync(at(FX + f))); return (b.length === 7705 ? b : decompress(b)).slice(4); };
  const a = S.decodePatch(load('patch_a57_1_midi_cc56.bin'));
  presetInfo(load('patch_a57_1_midi_cc56.bin')); // the engine accepts a Stage image
  assert.equal(a.name, 'syn2 - bog ecs B');
  assert.equal(S.analyseRouting(a.routing).type, 'Serial');
  assert.equal(a.scenes[4].name, 'Scene 5');
  assert.equal(a.scenes[0].volume, 56);
  assert.deepEqual(a.patchMidi, [{ ch: 0, cmd: 56, data: 127 }]);
  assert.equal(a.blocks[0].slot, 2);
  assert.equal(a.exp[2].targets[3].offTime, 600);
  for (const b of a.blocks.filter((x) => !x.empty)) {
    const e = effect(b.code);
    assert.ok(e, `unknown effect ${b.code}`);
    for (const p of e.params) for (let s = 0; s < 5; s++) {
      const v = b.values[s][p.id];
      assert.ok((v >= p.min - 1e-3 && v <= p.max + 1e-3) || p.name === 'Time', `${e.name} ${p.name} = ${v}`);
    }
  }
  const u = S.decodePatch(load('patch_input_source_usb34.bin'));
  assert.equal(u.routing.in[0].name, 'USB 3/4');
  assert.ok(S.checkPatch(u, 0, effect).some((x) => x.level === 'bad'));
  assert.equal(S.analyseRouting(S.decodePatch(load('patch_input_source_input.bin')).routing).type, 'Chain A only');
  console.log('real Stage images ok:', a.blocks.filter((b) => !b.empty).map((b) => `${S.posName(b.pos)} ${effect(b.code).name}`).join(', '));
}

// Every request must be byte for byte the one used on a real Stage (RE/tools/make_get_vectors.py). Byte 7 is a checksum the pedal ignores.
const ref = JSON.parse(readFileSync(at('get_frames.json'), 'utf8')), hex = (b) => Buffer.from(b).toString('hex');
const same = (key, cmd, payload = new Uint8Array(0)) => {
  const fs = encodeTransfer(cmd, payload, 0x11), r = Buffer.from(ref[key], 'hex'), f = Buffer.from(fs[0]);
  assert.equal(fs.length, 1); r[7] = f[7] = 0; assert.equal(hex(f), hex(r), `request ${key}`);
};
same('scene', GET.SCENE);
for (const i of [0, 138, 299]) same(`patch${i}`, GET.PATCH, u32le(i));
for (const n of [0, 1, 2, 3, 6, 7, 8, 9, 10]) same(`page${n}`, n << 16);
for (const [k, c] of Object.entries({ patches: GET.PATCH_NAMES, irs: GET.IR_NAMES, clones: GET.CLONE_NAMES, nams: GET.NAM_NAMES, firmware: GET.FIRMWARE })) if (ref[`inv_${k}`]) same(`inv_${k}`, c); else console.log('no reference for', k);
console.log('requests identical to the Stage ones');

const demo = new DemoLink(lib), types = [];
for (let i = 0; i < 5; i++) {
  const p = S.decodePatch(await demo.readPatch(i));
  types.push(S.analyseRouting(p.routing).type);
  console.log(`  ${p.name} | ${types[i]} | ${S.describeRouting(p.routing)}\n     ${S.checkPatch(p, 0, effect).map((x) => `${x.level}: ${x.text}`).join('\n     ')}`);
}
assert.deepEqual(types, ['Split-Mix', 'Serial', 'Y-A/B', 'A/B-Y', 'Chain A only']);

// Editing works on a copy: every change must come back from the decoder, and nothing else may move.
{
  const P = (e) => S.decodePatch(e.raw), raw = demo.original(0), keep = raw.slice(), e = new PatchEditor(raw), all = [0, 1, 2, 3, 4], od = allEffects().find((x) => x.name === 'Green Drive');
  assert.deepEqual(P(e), S.decodePatch(raw));
  e.name('My Patch'); e.sceneName(1, 'Verse'); e.volume([2], 77); e.tempo(all, 96); e.param([1], 3, 2, 12.5); e.power([0], 2, true);
  let p = P(e);
  assert.deepEqual([p.name, p.scenes[1].name, p.scenes[2].volume, p.scenes[4].tempo, p.blocks[3].values[1][2], p.blocks[3].values[0][2], p.blocks[2].on[0]], ['My Patch', 'Verse', 77, 96, 12.5, 50, true]);
  e.swap(3, 7); p = P(e); // the amp moves, its quick knob follows
  assert.equal(effect(p.blocks[7].code).name, 'Black Twin'); assert.ok(p.blocks[3].empty); assert.equal(p.quick[0].pos, 7);
  e.effect(7, od.code, od.category, effect(od.code).params); p = P(e);
  assert.equal(effect(p.blocks[7].code).name, 'Green Drive'); assert.equal(p.quick[0].pos, 255); assert.ok(p.blocks[7].on.every(Boolean));
  e.remove(10); p = P(e); assert.ok(p.blocks[10].empty); assert.deepEqual(p.footswitches[5].positions, []);
  for (const t of ['Parallel', 'Serial', 'Split-Mix', 'Y-A/B', 'A/B-Y', 'Serial', 'Parallel']) { e.route(t); p = P(e); assert.equal(S.analyseRouting(p.routing).type, t); assert.ok(S.analyseRouting(p.routing).paths.every((x) => x.out.source !== 3), t); }
  e.footswitch(3, 'slots'); e.footswitchSlot(3, 4, true); e.footswitch(0, 13); e.quick(2, 4, 2); e.target(1, 2, 4, 2, 10, 90); e.autoOff(1, 2, true); e.io(false, 0, 1, -6); p = P(e);
  assert.ok(p.footswitches[3].positions.includes(4)); assert.equal(p.footswitches[0].code, 13); assert.deepEqual(p.quick[2], { pos: 4, param: 2 });
  assert.deepEqual({ ...p.exp[1].targets[2], curve: 0, offTime: 0 }, { pos: 4, param: 2, min: 10, max: 90, curve: 0, autoOff: true, offTime: 0 }); assert.equal(p.routing.in[0].b, -6);
  assert.deepEqual(raw, keep, 'the original image is not touched'); assert.equal(e.raw.length, raw.length);
  for (const x of allEffects()) { e.effect(0, x.code, x.category, effect(x.code).params); assert.equal(P(e).blocks[0].code, x.code); }
  console.log(`editing ok, ${allEffects().length} effects`);
}

await demo.readPatch(2);
const bk = await makeBackup(demo, { count: 6 });
assert.equal(demo.index, 2, 'the active patch comes back');
const zip = await readZip(new Uint8Array(await bk.blob.arrayBuffer()));
assert.equal(bk.manifest.patches.length, 6);
assert.equal(bk.manifest.failed.length, 0);
assert.deepEqual(decodePrst(zip.get(bk.manifest.patches[1].file)), demo.patches[1]);

// A backup opens like the pedal it came from, and note lengths are read as such.
const bkl = await BackupLink.open(lib, new Uint8Array(await bk.blob.arrayBuffer()));
assert.equal(bkl.index, 2); assert.deepEqual(await bkl.readPatch(1), demo.patches[1]); assert.ok((await bkl.globalPage(3)).length === 148);
await assert.rejects(BackupLink.open(lib, new Uint8Array(30)), /ZIP/);
const { asRead, valueText: vt } = await import('../js/library.js');
const pp = effect(allEffects().find((x) => x.name === 'Ping-Pong').code), time = pp.params[1];
assert.equal(time.syncBy, 6); assert.equal(pp.params[3].syncBy, undefined);
assert.equal(vt(asRead(time, { 6: 1 }), 5), '1/4D'); assert.equal(vt(asRead(time, { 6: 0 }), 500), '500 ms');

// Read-only guard: no set message may reach the port.
const sent = [];
const port = () => Object.assign(new EventTarget(), { name: 'Ampero II Stage MIDI', open: async () => {}, close: async () => {}, send: (f) => sent.push(f) });
const access = { inputs: new Map([['i', port()]]), outputs: new Map([['o', port()]]) };
Object.defineProperty(globalThis, 'navigator', { value: { requestMIDIAccess: async () => access }, configurable: true });
await assert.rejects(StageLink.connect(() => {}), /no answer/);
assert.ok(sent.length > 5 && sent.every((f) => f[8] === 0x11), 'only requests (the hello frame also has 0x11 at byte 8)');
let dev;
const { open } = AmperoDevice.prototype, { currentIndex } = StageLink.prototype;
AmperoDevice.prototype.open = async () => {};
StageLink.prototype.currentIndex = function stop() { dev = this.dev; throw new Error('stop'); };
await assert.rejects(StageLink.connect(() => {}), /stop/);
Object.assign(AmperoDevice.prototype, { open }); StageLink.prototype.currentIndex = currentIndex;
// Firmware names: stock "V1.7.0", modified firmwares without the V ("1.70.34", "1.7.0-34") are accepted too (the app warns once).
{
  const { isStockFirmware } = await import('../js/engine/device.js');
  for (const [answer, ok, stock] of [['V1.7.0', true, true], ['1.70.34', true, false], ['1.7.0-34', true, false], ['V1.7.0-34', true, false], ['Midi Through', false, false]]) {
    const d = new AmperoDevice(port(), port()); d.bluetooth = true; d.request = async () => new TextEncoder().encode(`${answer}\0`);
    if (ok) { assert.equal(await d.open(), answer); assert.equal(isStockFirmware(d.firmware), stock, answer); } else await assert.rejects(d.open(), /not an Ampero II/);
    d.close();
  }
}
// Live editing: only edit-buffer commands, only the scene that plays, nothing without a confirmed command.
{
  const { live, NotLive, LiveEditor, LIVE } = await import('../js/live.js'), { PatchEditor: PE } = await import('../js/edit.js'), raw = demo.original(0), e = new LiveEditor(raw, 0), was = S.decodePatch(raw);
  for (let v = 0; v < 30; v++) e.param([0], 3, 0, v);
  e.power([0], 3, false);
  assert.equal(e.out.size, 2, 'a drag is one message'); assert.deepEqual([...e.out.values()][0], live.param(3, 0, 29));
  assert.throws(() => e.param([1], 3, 0, 5), NotLive); for (const f of [() => e.name('x')]) assert.throws(f, NotLive);
  assert.ok([0x05000000, 0x05000006, 0x01000001].every((c) => !LIVE.has(c)), 'save, reset and whole patch are not live commands');
  const p = new PE(raw); p.param([0], 4, 0, 33); const q = S.decodePatch(p.raw); // scenes that follow scene 1 change with it
  assert.deepEqual(q.blocks[4].values.map((v) => v[0]), [33, 33, 33, 33, 33]); p.param([2], 4, 0, 44); p.param([0], 4, 0, 10);
  assert.deepEqual(S.decodePatch(p.raw).blocks[4].values.map((v) => v[0]), [10, 10, 44, 10, 10]); assert.equal(was.blocks[3].on[0], true);
}

{
  const { samePatch } = await import('../js/link.js'), a = demo.original(0), b = a.slice(); assert.ok(samePatch(a, b));
  b[26] ^= 1; assert.ok(samePatch(a, b), 'state byte of the pedal'); b[1600] ^= 1; assert.ok(!samePatch(a, b));
  const c = demo.original(1), d = c.slice(); d[138] ^= 1; assert.ok(samePatch(c, d), 'parameter of an unused knob'); const f = demo.original(0), g = f.slice(); g[138] ^= 1; assert.ok(!samePatch(f, g), 'a used knob counts');
}

{
  const g = await import('../js/globals.js'), hex = ([c, p]) => `${c.toString(16)}:${Buffer.from(p).toString('hex')}`;
  assert.equal(hex(g.settingMessage(1, 15, 1)), '10010:01'); assert.equal(hex(g.settingMessage(7, 1, 2)), '70001:01000200'); assert.equal(hex(g.eqMessage(10, 3)), '30002:0a00000000004040');
  for (const f of [() => g.settingMessage(6, 4, 1), () => g.settingMessage(2, 0, -62), () => g.settingMessage(2, 4, 7), () => g.settingMessage(8, 6, 9), () => g.settingMessage(7, 5, 14), () => g.settingMessage(1, 0, 3), () => g.settingMessage(7, 2, 14), () => g.eqMessage(10, 13), () => g.eqMessage(30, -1), () => g.eqMessage(8, NaN)]) assert.throws(f);
  for (const m of [g.settingMessage(8, 3, 1), g.settingMessage(7, 3, 41), g.eqMessage(29, 0.71)]) assert.ok(g.isSettingMessage(...m));
  for (const [c, p] of [[0x00060004, [1]], [0x00080005, [1]], [0x000a0001, [1]], [0x00010001, [3]], [0x00080009, [1]], [0x00070001, [0, 1, 1, 0]], [0x05000006, [0, 0, 0, 0]], [0x00030001, [2, 0, 0, 0]], [0x00030001, [1, 0]]]) assert.ok(!g.isSettingMessage(c, Uint8Array.from(p)), c.toString(16));
  assert.equal(hex(g.eqSwitchMessage(1)), '30001:01000000'); assert.ok(g.isSettingMessage(...g.eqSwitchMessage(0))); assert.throws(() => g.eqSwitchMessage(2));
  assert.equal(hex(g.settingMessage(2, 0, -61)), '20001:c3'); assert.ok(g.isSettingMessage(0x00020001, Uint8Array.of(0xc3))); assert.equal(hex(g.settingMessage(7, 7, 16)), '70003:03001000'); assert.equal(hex(g.settingMessage(6, 8, 16)), '60009:10');
  assert.equal(g.settingChanges({ 2: Uint8Array.of(0, 0, 0, 0, 0) }, { 2: Uint8Array.of(0xc3, 0, 0, 0, 0) }).list[0].v, -61);
  assert.equal(hex(g.eqOutputMessage(2)), '30003:02000000'); assert.ok(g.isSettingMessage(...g.eqOutputMessage(0))); assert.throws(() => g.eqOutputMessage(3)); assert.ok(!g.isSettingMessage(0x00030003, Uint8Array.of(3, 0, 0, 0)));
  assert.equal(hex(g.eqMessage(30, 50)), '30002:1e00000000004842'); assert.throws(() => g.eqMessage(30, 101)); assert.throws(() => g.eqMessage(31, 1));
}

const before = sent.length;

for (const p of [() => dev.selectPreset(1), () => dev.writePreset(1, demo.first), () => dev.selectScene(1), () => dev.send(0x01040003, new Uint8Array(8))]) await assert.rejects(p(), /blocked/);
assert.equal(sent.length, before);
dev.editing = true; dev.saveTo = 5; dev.writeTo = 5; for (const p of [() => dev.writePreset(1, demo.first), () => dev.send(0x05000000, new Uint8Array(21)), () => dev.send(0x05000006, new Uint8Array(4))]) await assert.rejects(p(), /blocked/);
assert.equal(sent.length, before, 'saving and reset stay blocked while editing');
{ // uploads: only the one slot that uploadFile opens
  const { namPayload, irPayload } = await import('../js/engine/protocol.js'), nam = namPayload(3, 'x', new Uint8Array(40)), ir = irPayload(4, 'y', new Int32Array(2048));
  for (const p of [() => dev.send(0x08000000, nam), () => dev.send(0x04000000, ir)]) await assert.rejects(p(), /blocked/);
  dev.uploadTo = [0x08000000, 4, 2]; await assert.rejects(dev.send(0x08000000, nam), /blocked/, 'another NAM slot'); await assert.rejects(dev.send(0x04000000, ir), /blocked/);
  assert.equal(sent.length, before, 'no upload went out');
  dev.uploadTo = [0x04000000, 0, 34]; await dev.send(0x04000000, ir); assert.ok(sent.length > before, 'User IR 5 goes out');
  dev.uploadTo = null; sent.length = before;
}
{ // undo on the pedal: live changes back to the patch before, exactly
  const { LiveEditor } = await import('../js/live.js'), { undoOn } = await import('../js/undo.js'), fxs = allEffects();
  const od = fxs.find((x) => x.name === 'Green Drive'), dl = fxs.find((x) => x.name === 'Analog Delay M');
  const steps = [
    ['a value', (e) => e.param([0], 1, 0, 0.77)],
    ['on / off', (e) => e.power([0], 1, false)],
    ['an effect', (e) => e.effect(2, od.code, od.category, effect(od.code).params)],
    ['an empty place', (e) => e.remove(2)],
    ['an effect in an empty place', (e) => { const p = S.decodePatch(e.raw).blocks.findIndex((b) => b.empty); e.effect(p, dl.code, dl.category, effect(dl.code).params); }],
    ['two places', (e) => e.swap(1, 3)],
    ['the routing', (e) => e.route('Split-Mix')],
    ['a quick knob', (e) => e.quick(0, 4, 1)],
    ['a footswitch', (e) => e.footswitch(2, 'slots')],
    ['a pedal target', (e) => e.target(0, 1, 2, 0, 0.1, 0.9)],
    ['the volume', (e) => e.volume([0], 40)],
    ['a scene name', (e) => e.sceneName(2, 'Solo')],
  ];
  for (const n of [0, 1, 2]) for (const [what, fn] of steps) {
    const before = demo.original(n), e = new LiveEditor(before, 0);
    try { fn(e); } catch { continue; }
    if (e.raw.every((v, i) => v === before[i])) continue;
    const back = new LiveEditor(e.raw, 0);
    const r = undoOn(back, before, 0); assert.ok(r === 'exact' || (r === 'scene' && /effect|empty/.test(what)), `undo of ${what} (patch ${n}) gives the patch before: ${r}`);
    assert.ok(back.out.size > 0, `undo of ${what} sends something`);
  }
  const before = demo.original(0), e = new LiveEditor(before, 0); for (const [, fn] of steps.slice(0, 3)) fn(e);
  const back = new LiveEditor(e.raw, 0); assert.ok(undoOn(back, before, 0), 'three changes at once');
  { const x = new LiveEditor(demo.original(0), 0), y = new LiveEditor(demo.original(1), 0); assert.equal(undoOn(x, demo.original(1), 0) === 'exact' || undoOn(y, demo.original(0), 0), false, 'another patch is not an undo'); }
  console.log('undo ok');
}
await import('./profile.mjs');
await import('./uploads.mjs');
await import('./t3k.mjs');
await import('./ble.mjs');
await import('./update.mjs');
console.log('all checks passed');
process.exit(0);
