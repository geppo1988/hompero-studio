// A whole patch from a description, in one go: an empty patch of the pedal, then the same checked changes an agent can make one by one.
// Pure functions: no DOM, no MIDI.
import { PatchEditor } from '../edit.js';
import { decodePatch, posName } from '../stage.js';
import { categories } from '../library.js';
import { applyChanges } from '../agent/edits.js';
import { blockOf } from '../agent/read.js';

const SOUND = ['AMP', 'PRE AMP', 'NAM', 'CLONE'];
/** A careful scene volume to start with, until the user has listened: higher without an amp, a little higher for a solo. */
export const startVolume = (role, amp) => (!amp ? 70 : role === 'solo' || role === 'fill' ? 53 : 47);

/** empty = the raw patch of an empty place. Gives it clean scenes: none in use, all follow scene 1, as in a new patch. */
function clean(empty) {
  if (decodePatch(empty).blocks.some((b) => !b.empty)) throw new Error('the model for a new patch is not empty');
  const e = new PatchEditor(empty), { L } = e, N = e.profile.scenes;
  e.sc.b.fill(0, L.TOUCHED, L.F_VOLUME); e.sc.b.fill(255, L.F_VOLUME, L.NAMES);
  for (let n = 0; n < N; n++) { e.sc.d.setUint16(L.VOL + 2 * n, 50, true); e.sc.d.setUint16(L.TEMPO + 2 * n, 120, true); e.sceneName(n, `Scene ${n + 1}`); }
  return e;
}

/**
 * plan = {name, routing, blocks: [{block, effect, category, params, on_in}], scenes: [{name, role, volume, tempo, params: [{block, param, value}]}], changes}.
 * Returns {raw, roles: {scene index: role}}. All mistakes are collected and told together: then nothing is made.
 */
export function buildPatch(empty, { name, routing, blocks, scenes, changes = [] }) {
  const e = clean(empty), N = e.profile.scenes, wrong = [], roles = {}, seen = new Set();
  const go = (where, list, at = [0]) => { for (const c of list) try { applyChanges(e, [c], at); } catch (x) { wrong.push(`${where}: ${x.message.replace(/^Change 1 \(\w+\): |\. Nothing was changed$/g, '')}`); } };
  if (scenes.length > N) throw new Error(`This pedal has ${N} scenes, not ${scenes.length}`);
  go('name', [{ op: 'rename_patch', name }]);
  const inB = blocks.some((b) => /^\s*B/i.test(b.block));
  if (routing || inB) go('routing', [{ op: 'set_routing', type: routing ?? 'Serial' }]);
  go('input', [{ op: 'set_input', chain: 'A', source: 'Input' }]);
  for (const b of blocks) {
    let pos; try { pos = posName(blockOf(b.block)); } catch (x) { wrong.push(x.message); continue; }
    if (seen.has(pos)) { wrong.push(`${pos} is used twice`); continue; } seen.add(pos);
    const on = b.on_in ?? scenes.map((_s, n) => n + 1), far = on.filter((n) => n > scenes.length);
    if (far.length) wrong.push(`${pos}: on_in names scene ${far.join(', ')}, but there are ${scenes.length}`);
    const n0 = wrong.length; go(pos, [{ op: 'set_effect', block: pos, effect: b.effect, ...(b.category ? { category: b.category } : {}) }]); if (wrong.length > n0) continue;
    // Sync first: it changes what the time means
    go(`${pos} ${b.effect}`, Object.entries(b.params ?? {}).sort(([x], [y]) => (y === 'Sync') - (x === 'Sync')).map(([param, value]) => ({ op: 'set_param', block: pos, param, value })));
    scenes.forEach((_s, n) => go(pos, [{ op: 'set_power', block: pos, on: on.includes(n + 1) }], [n]));
  }
  const names = new Set();
  scenes.forEach((s, n) => {
    const at = `scene ${n + 1}`; if (names.has(s.name.toLowerCase())) wrong.push(`${at}: two scenes are called ${s.name}`); names.add(s.name.toLowerCase());
    const before = n ? null : decodePatch(e.raw).blocks;
    roles[n] = s.role; go(at, [{ op: 'rename_scene', name: s.name }, ...(s.params ?? []).map((p) => ({ op: 'set_param', ...p })), ...(s.tempo ? [{ op: 'set_tempo', value: s.tempo }] : [])], [n]);
    // the other scenes follow scene 1: what was said for scene 1 alone must not reach them
    if (before) decodePatch(e.raw).blocks.forEach((b, pos) => b.values[0].forEach((v, id) => { const old = before[pos].values[0][id]; if (v !== old) for (let k = 1; k < scenes.length; k++) e.param([k], pos, id, old); }));
  });
  const p = decodePatch(e.raw);
  scenes.forEach((s, n) => go(`scene ${n + 1}`, [{ op: 'set_volume', value: s.volume ?? startVolume(s.role, p.blocks.some((b) => !b.empty && b.on[n] && SOUND.includes(categories()[b.category]))) }], [n]));
  for (let k = 0; k < Math.min(scenes.length, e.profile.footswitches); k++) go(`footswitch ${k + 1}`, [{ op: 'set_footswitch', footswitch: k + 1, job: `Scene ${k + 1}` }]);
  changes.forEach((c, k) => go(`changes ${k + 1} (${c.op})`, [c]));
  if (wrong.length) throw new Error(`Nothing was made. ${wrong.length === 1 ? 'To correct' : `${wrong.length} things to correct`}: ${wrong.slice(0, 15).join('; ')}${wrong.length > 15 ? `; and ${wrong.length - 15} more` : ''}`);
  return { raw: e.raw, roles };
}
