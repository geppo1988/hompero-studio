// Copy a scene into another (js/scenecopy.js): diff, choice, edit, live messages, scenes that follow scene 1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setLibrary, effect } from '../js/library.js';
import { decodePatch } from '../js/stage.js';
import { PatchEditor } from '../js/edit.js';
import { LiveEditor, NotLive } from '../js/live.js';
import { DemoLink } from '../js/demo.js';
import { STAGE, STOMP } from '../js/profile.js';
import { sceneDiff, picked, applyCopy, alsoChanged } from '../js/scenecopy.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const lib = JSON.parse(readFileSync(at('../data/library.json'), 'utf8')); setLibrary(lib);
const paramsOf = (code) => effect(code)?.params ?? [];
const same = (p, a, b) => p.blocks.filter((x) => !x.empty).every((x) => x.on[a] === x.on[b] && paramsOf(x.code).every((q) => Math.abs(x.values[a][q.id] - x.values[b][q.id]) < 1e-4))
  && p.scenes[a].volume === p.scenes[b].volume && p.scenes[a].tempo === p.scenes[b].tempo;

for (const pr of [STAGE, STOMP]) {
  const demo = new DemoLink(lib, pr);
  for (let i = 0; i < 3; i++) {
    const raw = await demo.readPatch(i), p = decodePatch(raw), N = pr.scenes;
    for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) {
      if (from === to) continue;
      const d = sceneDiff(p, from, to, paramsOf), all = picked(d, new Set(), { name: true });
      const e = new PatchEditor(raw); applyCopy(e, to, all);
      const q = decodePatch(e.raw);
      assert.ok(same(q, from, to), `${pr.id} patch ${i}: scene ${from + 1} copied into ${to + 1}`);
      assert.equal(q.scenes[to].name, p.scenes[from].name);
      // only scene 1 can drag others along (they follow it); a copy into scene 2… touches nothing else
      const side = alsoChanged(p, q, to);
      if (to) assert.deepEqual(side, [], `${pr.id} patch ${i}: ${from + 1} → ${to + 1} changes only scene ${to + 1}`);
      assert.equal(sceneDiff(q, from, to, paramsOf).blocks.every((x) => !x.power && !x.values.length), true, 'nothing left to copy');
    }
  }
}

// the demo "Twin Split": Crunch (2) into Lead (3), with a choice
{
  const raw = await new DemoLink(lib, STAGE).readPatch(0), p = decodePatch(raw), d = sceneDiff(p, 1, 2, paramsOf);
  const ch = d.blocks.filter((x) => x.power || x.values.length);
  assert.ok(ch.length >= 2 && d.volume, 'Twin Split: blocks and the patch volume differ');
  const n = picked(d, new Set()).length, skip = new Set([`${ch[0].pos}`, 'volume']);
  assert.equal(picked(d, skip).length, n - ch[0].values.length - (ch[0].power ? 1 : 0) - 1, 'unticked block and volume are left out');
  const e = new PatchEditor(raw); applyCopy(e, 2, picked(d, skip)); const q = decodePatch(e.raw);
  assert.equal(q.scenes[2].volume, p.scenes[2].volume, 'volume kept');
  assert.deepEqual(q.blocks[ch[0].pos].values[2], p.blocks[ch[0].pos].values[2], 'unticked block kept');
  assert.equal(picked(d, new Set()).some((c) => c.kind === 'name'), false, 'the name only when asked');

  // live: only into the scene that plays, and the messages are the usual param / power / volume ones
  const live = new LiveEditor(raw, 2); applyCopy(live, 2, picked(d, new Set()));
  assert.ok(live.out.size >= picked(d, new Set()).length - 1 && [...live.out.keys()].every((k) => /^(p\d+\.\d+|power.*|volume)$/.test(k)), [...live.out.keys()].join(' '));
  assert.throws(() => applyCopy(new LiveEditor(raw, 0), 2, picked(d, new Set())), NotLive, 'not into a scene that does not play');

  // a block switched on / off only
  const e2 = new PatchEditor(raw); const b = p.blocks.find((x) => !x.empty); e2.power([3], b.pos, !b.on[3]);
  const p2 = decodePatch(e2.raw), d2 = sceneDiff(p2, 3, 4, paramsOf).blocks.find((x) => x.pos === b.pos);
  assert.deepEqual(d2.power, [b.on[4], !b.on[3]]); assert.equal(d2.values.length, 0);
}
console.log('scene copy ok (Stage + Stomp demo patches, every pair of scenes; choice; live messages; on / off only)');

// ---- patch-wide changes go through scene 1 (crash "SceneNum == SCENE_1" when a new effect came in scene 3, 2026-12-19)
{
  const { StageLink, WIDE } = await import('../js/link.js');
  const { live, SET } = await import('../js/live.js');
  const sent = [], link = new StageLink({ editing: true, send: async (...m) => { sent.push(m); }, close() {} });
  link.profile = STAGE; link.dev.editing = true;
  const raw = await new DemoLink(lib, STAGE).readPatch(0), p = decodePatch(raw);
  const empty = p.blocks.find((b) => b.empty) ?? p.blocks[11];
  const sceneOf = (m) => (m[0] === SET.SCENE ? m[1][0] : null);
  // in scene 3: a new effect, then a knob in the same burst
  let e = new LiveEditor(raw, 2); e.effect(empty.pos, 0x01000001, 1, []); e.param([2], p.blocks.find((b) => !b.empty).pos, 0, 0.5);
  assert.ok([...e.out.keys()].some((k) => WIDE.test(k)) && [...e.out.keys()].some((k) => !WIDE.test(k)));
  await link.push(e.out, 2);
  const order = sent.map((m) => (sceneOf(m) !== null ? `scene${sceneOf(m)}` : m[0] === SET.MODEL ? 'model' : m[0] === SET.PARAM ? 'param' : 'other'));
  assert.deepEqual(order, ['scene0', 'model', 'scene2', 'param'], `effect in scene 1, knob back in scene 3: ${order}`);
  // a wide change alone ends back in scene 3
  sent.length = 0; e = new LiveEditor(raw, 2); e.remove(empty.pos); await link.push(e.out, 2);
  assert.deepEqual(sent.map((m) => sceneOf(m) ?? 'x'), [0, 'x', 2]);
  // in scene 1 nothing extra
  sent.length = 0; e = new LiveEditor(raw, 0); e.remove(empty.pos); await link.push(e.out, 0);
  assert.equal(sent.filter((m) => sceneOf(m) !== null).length, 0);
  // knobs, on / off, volume in scene 3 stay in scene 3
  sent.length = 0; e = new LiveEditor(raw, 2); e.volume([2], 50); e.power([2], p.blocks.find((b) => !b.empty).pos, false); await link.push(e.out, 2);
  assert.equal(sent.filter((m) => sceneOf(m) !== null).length, 0);
  // settings and Global EQ are not patch changes
  for (const k of ['setting', 'eq:main', 'eq:3', 'scene', 'p3.4', 'power', 'volume', 'tempo', 'name2']) assert.ok(!WIDE.test(k), k);
  for (const k of ['m4', 'order', 'q1', 'fs', 'fs3', 'et5', 'er11', 's01', 'io102', 'split', 'mix', 'mode', 'sp2', 'mp6', 'r3']) assert.ok(WIDE.test(k), k);
  void live;
}
console.log('patch-wide changes through scene 1 ok');
