// node test/make.mjs : making a patch: the guide, a draft in one go, what the check says, the finished file. Invented patches only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePatch } from '../js/stage.js';
import { setLibrary } from '../js/library.js';
import { DemoLink } from '../js/demo.js';
import { PatchEditor } from '../js/edit.js';
import { AMPERO2, STOMP, completePatch } from '../js/profile.js';
import { applyChanges } from '../js/agent/edits.js';
import { TOOLS, INSTRUCTIONS, schemaOf, check } from '../js/agent/tools.js';
import { GUIDE, TOPICS } from '../js/make/guide.js';
import { buildPatch } from '../js/make/build.js';
import { inspect, scenesInUse } from '../js/make/check.js';
import { forFile } from '../js/make/tools.js';

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), lib = json('../data/library.json'); setLibrary(lib);
let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log(`ok  ${name}`); };
const empty = new DemoLink(lib).empty, PLAN = {
  name: 'Test Song', blocks: [{ block: 'A1', effect: 'AI Gate' }, { block: 'A2', effect: 'Green Drive', params: { Gain: 40 }, on_in: [2] }, { block: 'A3', effect: 'Black Twin', category: 'AMP', params: { Treble: 55 } }, { block: 'A4', effect: 'UK Green 4x12' }, { block: 'A5', effect: 'Para EQ 1' }, { block: 'A6', effect: 'Large Plate', params: { Mix: 20, Trail: 'On' } }],
  scenes: [{ name: 'Verse', role: 'arpeggio', params: [{ block: 'A3', param: 'Treble', value: 70 }] }, { name: 'Lead', role: 'solo', params: [{ block: 'A6', param: 'Mix', value: 35 }] }],
  changes: [{ op: 'set_knob', knob: 3, target: 'A6 Mix' }] };
const plan = (more) => ({ ...structuredClone(PLAN), ...more }), texts = (raw, o = {}) => inspect(raw, o).map((x) => `${x.level}: ${x.text}${x.scenes ? ` [${x.scenes}]` : ''}`).join('\n');
const change = (raw, list, at = [0]) => { const e = new PatchEditor(raw); applyChanges(e, list, at); return e.raw; };

await ok('the guide: every topic, short enough to read, named in the tool and in the instructions', () => {
  assert.deepEqual(TOOLS.find((t) => t.name === 'preset_guide').inputSchema.properties.topic.enum, TOPICS); assert.match(INSTRUCTIONS, /preset_guide/); assert.equal(TOPICS[0], 'workflow');
  const names = new Set(TOOLS.map((t) => t.name)); for (const [k, t] of Object.entries(GUIDE)) { assert.ok(t.length > 500 && t.length < 4500, `${k}: ${t.length}`); for (const [w] of t.matchAll(/\b[a-z]+_[a-z_]+\b/g)) assert.ok(names.has(w) || ['set_footswitch', 'set_knob', 'set_exp', 'set_mix', 'set_split', 'set_routing'].includes(w), `${k}: ${w}`); }
  const all = Object.values(lib.algs).map((a) => a.n).join('|'); for (const w of ['Black', 'Silver', 'Jazz', 'Voxy', 'Match', 'Emperor', 'Tweed', 'Baseman', 'Marshell Blues', 'Marshell 45', 'Marshell 50', 'Marshell SLP', 'Marshell 800', 'Marshell 900', 'Fryman', 'Rector', 'Eddie', 'Engle', 'Dizzle', 'Ampage', 'Tang Bass', 'Messe Bass', 'Green Drive', 'Precise Attack', 'Para EQ 1']) assert.ok(all.includes(w), `${w} is in the library`);
});
await ok('a draft in one go', () => {
  check(PLAN, schemaOf('make_patch')); const model = empty.slice(), { raw, roles } = buildPatch(empty, PLAN), p = decodePatch(raw); assert.deepEqual(empty, model); assert.deepEqual(roles, { 0: 'arpeggio', 1: 'solo' });
  assert.equal(p.name, 'Test Song'); assert.deepEqual(p.scenes.slice(0, 3).map((s) => s.name), ['Verse', 'Lead', 'Scene 3']); assert.deepEqual(scenesInUse(raw), [0, 1]); assert.deepEqual(p.blocks[1].on, [false, true, false, false, false]);
  const of = (pos, name) => { const q = lib.algs[p.blocks[pos].code].p.find((x) => x.n === name); return p.blocks[pos].values.map((v) => v[q.i]); };
  assert.deepEqual(of(2, 'Treble').slice(0, 2), [70, 55], 'a value for scene 1 alone does not reach scene 2'); assert.deepEqual(of(5, 'Mix').slice(0, 2), [20, 35]); assert.deepEqual(p.footswitches.slice(0, 2).map((f) => f.code), [27, 28]);
  assert.ok(p.scenes[1].volume > p.scenes[0].volume); assert.equal(decodePatch(buildPatch(empty, plan({ blocks: PLAN.blocks.map((b) => (b.block === 'A4' ? { ...b, block: 'B1' } : b)) })).raw).routing.serial, true);
  for (const pr of [AMPERO2, STOMP]) assert.equal(decodePatch(buildPatch(new DemoLink(lib, pr).empty, plan({ changes: [] })).raw).name, 'Test Song');
});
await ok('mistakes are told together, and nothing is made', () => {
  const bad = (more, ...re) => { for (const r of re) assert.throws(() => buildPatch(empty, plan(more)), r); };
  bad({ blocks: [{ block: 'A1', effect: 'Nope 3000' }, { block: 'A1', effect: 'AI Gate' }, { block: 'A3', effect: 'Black Twin', category: 'AMP', params: { Treble: 400 } }, { block: 'A6', effect: 'Large Plate', on_in: [4] }] }, /no effect "Nope 3000"/, /A1 is used twice/, /Treble: "400" is not possible/, /on_in names scene 4/, /things to correct/);
  bad({ scenes: [{ name: 'Verse', role: 'riff' }, { name: 'verse', role: 'solo' }], blocks: [PLAN.blocks[2], PLAN.blocks[5]] }, /two scenes are called/); bad({ name: 'Café' }, /plain letters/); bad({ changes: [{ op: 'set_knob', knob: 1, target: 'B4 Gain' }] }, /changes 1 \(set_knob\): B4 is empty/);
  assert.throws(() => buildPatch(new DemoLink(lib).patches[0], PLAN), /not empty/); assert.throws(() => check(plan({ scenes: [{ name: 'Too long name', role: 'riff' }] }), schemaOf('make_patch')), /too long/);
});
await ok('what the check says', () => {
  const { raw, roles } = buildPatch(empty, PLAN); assert.equal(texts(raw, { roles }), '');
  assert.match(texts(change(raw, [{ op: 'remove_effect', block: 'A4' }])), /risk: .*no CAB or IR/); assert.match(texts(change(raw, [{ op: 'remove_effect', block: 'A3' }, { op: 'remove_effect', block: 'A2' }, { op: 'remove_effect', block: 'A5' }])), /risk: No amp/); assert.doesNotMatch(texts(change(raw, [{ op: 'remove_effect', block: 'A3' }, { op: 'remove_effect', block: 'A2' }])), /risk: No amp/, 'the equaliser is there already');
  assert.match(texts(change(raw, [{ op: 'set_volume', value: 80 }])), /note: Scene volume 80 is high/); assert.match(texts(change(raw, [{ op: 'set_effect', block: 'A1', effect: 'Tube Clipper' }, { op: 'set_param', block: 'A1', param: 'Gain', value: 60 }])), /Tube Clipper with Gain 42/);
  const full = change(raw, [{ op: 'set_effect', block: 'A5', effect: 'Digital Delay S' }, ...[1, 2, 3, 4, 5, 6].map((k) => ({ op: 'set_effect', block: `B${k}`, effect: 'Large Plate' })), { op: 'set_routing', type: 'Serial' }]); assert.match(texts(full), /note: All places are taken and there is no equaliser/);
  assert.match(texts(change(raw, [{ op: 'set_effect', block: 'B1', effect: 'Volume', category: 'VOL' }, { op: 'set_routing', type: 'Serial' }, { op: 'set_exp', pedal: 1, target_no: 1, target: 'B1 Volume', heel: 0, toe: 100 }])), /tuner/);
  const ir = change(raw, [{ op: 'set_effect', block: 'A4', effect: 'User IR 3' }]); assert.match(texts(ir, { lists: { ir: ['a', 'b', ''] } }), /problem: A4 User IR 3: this slot is empty/); assert.match(texts(ir, { lists: { ir: ['a', 'b', 'My cab'] } }), /My cab/);
  const squeezed = change(raw, [{ op: 'remove_effect', block: 'A3' }, { op: 'set_effect', block: 'A1', effect: 'Comprosso' }]); assert.match(texts(squeezed), /note: A1 Comprosso: .*costs loudness/); assert.doesNotMatch(texts(change(raw, [{ op: 'set_effect', block: 'A1', effect: 'Comprosso' }]), { roles: { 0: 'rhythm', 1: 'solo' } }), /costs loudness/);
  assert.match(texts(empty), /no effects/); for (const p of new DemoLink(lib).patches) assert.ok(Array.isArray(inspect(p)));
});
await ok('the finished file is the patch', () => { const { raw } = buildPatch(empty, PLAN), f = forFile(raw); assert.ok(f.length < raw.length); assert.deepEqual(completePatch(f).subarray(18), raw.subarray(18), 'the same after the header, which is empty in the demo'); });
console.log(`make: ${n} checks passed`);
