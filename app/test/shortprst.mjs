// Short .prst files: Hotone's software leaves out the auto-off data (Stage 7605 bytes), older versions more (Stage 7472).
// completePatch (js/profile.js) fills them up; restorePatch of the pedal link and of the demo take them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLibrary } from '../js/library.js';
import { decodePatch, sections } from '../js/stage.js';
import { DemoLink } from '../js/demo.js';
import { StageLink } from '../js/link.js';
import { STAGE, STOMP, AMPERO2, completePatch, patchSize, profileOf } from '../js/profile.js';

const lib = JSON.parse(readFileSync(new URL('../data/library.json', import.meta.url), 'utf8')); setLibrary(lib);
const build = (list) => { const parts = []; for (const [t, s] of list) { const h = new Uint8Array(8), v = new DataView(h.buffer); v.setUint32(0, t, true); v.setUint32(4, s.length, true); parts.push(...h, ...s); } return Uint8Array.from(parts); };
const cut = (raw, pr, old) => build([...sections(raw)].filter(([t]) => !(old && t === 9)).map(([t, s]) => [t,
  t === 7 ? s.slice(0, pr.ex.AUTO) : old && t === 0 ? s.slice(0, 6) : old && t === 5 ? s.slice(0, pr.sc.NAMES) : s]));
const sound = (raw) => { const d = decodePatch(raw); return [d.name, d.blocks, d.routing, d.footswitches.map((f) => [f.code, f.positions]), d.quick, d.scenes.map((s) => [s.volume, s.tempo]), d.exp.map((e) => e.targets.map((t) => [t.pos, t.param, t.min, t.max, t.curve]))]; };

assert.equal(patchSize(STAGE), 7701); assert.equal(patchSize(STOMP), 5068);
for (const pr of [STAGE, AMPERO2, STOMP]) {
  const demo = new DemoLink(lib, pr);
  const full = build([...sections(demo.patches[0])].map(([t, s]) => [t, t === 0 ? Uint8Array.from(pr.descriptor) : s])); // the demo's own Stage patches leave section 0 blank
  assert.equal(completePatch(full), full, 'a whole patch comes back as it is');
  for (const old of [false, true]) {
    const file = cut(full, pr, old), raw = completePatch(file);
    if (pr === STAGE) assert.equal(file.length, old ? 7472 : 7605);
    assert.equal(raw.length, patchSize(pr)); assert.equal(profileOf(raw), pr); assert.deepEqual(sound(raw), sound(full));
    const d = decodePatch(raw);
    assert.ok(d.exp.every((e) => e.targets.every((t) => t.autoOff === false && t.offTime === 600)));
    if (old) { assert.deepEqual(d.scenes.map((s) => s.name), d.scenes.map((_s, i) => `Scene ${i + 1}`)); assert.deepEqual(d.patchMidi, []); assert.ok(d.footswitches.every((f) => !f.midi.length)); }
    // the pedal link sends the whole patch, not the short file
    let sent = null; const link = { profile: pr, push: async () => {}, dev: { writePreset: async (_i, r) => { sent = r; throw new Error('sent'); } } };
    await assert.rejects(StageLink.prototype.restorePatch.call(link, 3, file), /sent/); assert.deepEqual(sent, raw);
    await demo.restorePatch(3, file, 0); assert.deepEqual(demo.patches[3], raw);
  }
}
// what is not a patch of a known model stays refused
const stage = new DemoLink(lib, STAGE), s0 = stage.patches[0], odd = build([...sections(s0)].map(([t, s]) => [t, t === 7 ? s.slice(0, 100) : s]));
assert.equal(completePatch(odd), null); assert.equal(completePatch(new Uint8Array(30)), null);
await assert.rejects(stage.restorePatch(0, odd, 0), /another firmware/); await assert.rejects(stage.restorePatch(0, cut(new DemoLink(lib, STOMP).patches[0], STOMP, true), 0), /another firmware/);
console.log('short .prst files: ok');
