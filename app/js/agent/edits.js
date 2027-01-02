// Changes in words ({op: 'set_param', block: 'A3', …}) into calls of an editor: PatchEditor for stored patches, LiveEditor for the one that plays.
// Everything is checked here first; a wrong value on the pedal can stop its firmware.
import { decodePatch, posName, fsName, isSlotFunction, IN_SOURCES, OUT_TARGETS, IN_CH, EMPTY } from '../stage.js';
import { effect, asRead, NOTE_DEFAULT } from '../library.js';
import { blockOf, findEffect, findParam, valueOf, splitName, SPLIT_LEVELS, MIX_LEVELS } from './read.js';

const low = (s) => String(s).trim().toLowerCase();
const need = (c, ...keys) => { for (const k of keys) if (c[k] === undefined) throw new Error(`${c.op} needs "${k}"`); };
const from = (list, v, what) => { const k = list.findIndex((x) => low(x) === low(v)); if (k < 0) throw new Error(`"${v}" is not possible as ${what}. Possible: ${list.join(', ')}`); return k; };
const inside = (v, min, max, what) => { if (typeof v !== 'number' || !(v >= min && v <= max)) throw new Error(`${what} must be from ${min} to ${max}`); return v; };
const whole = (v, min, max, what) => { if (!Number.isInteger(inside(v, min, max, what))) throw new Error(`${what} must be a whole number`); return v; };
const ascii = (v, max, what) => { if (!/^[\x20-\x7e]*$/.test(v) || !v.trim()) throw new Error(`${what}: only plain letters, numbers and signs, and not empty`); if (v.length > max) throw new Error(`${what} "${v}" is too long: at most ${max} characters`); return v.trim(); };
const NODE_LIMITS = { Level: [0, 100], Balance: [-50, 50], Pan: [-50, 50], Master: [0, 100], Polarity: [0, 1], Mono: [0, 1] };
export const JOBS = (profile) => [255, 13, 41, 18, 17, ...Array.from({ length: profile.scenes }, (_v, k) => 27 + k), ...(profile.id === 'stomp' ? [] : [16, 15, 39, 38])];

const SCENE_OPS = new Set(['set_param', 'set_power', 'set_volume', 'set_tempo']);
export const usesScene = (changes) => changes.some((c) => SCENE_OPS.has(c.op));

/** Makes the changes on editor e. scenes = scene indexes for the values of a scene. live = the patch that plays: its name is stored only by Save. */
export function applyChanges(e, changes, scenes, { live = false } = {}) {
  changes.forEach((c, k) => { try { one(e, c, scenes, live); } catch (x) { throw new Error(`Change ${k + 1} (${c.op}): ${x.message}. Nothing was changed`); } });
}
function one(e, c, scenes, live) {
  const p = decodePatch(e.raw), pr = e.profile, full = (pos) => { const b = p.blocks[pos]; if (b.empty) throw new Error(`${posName(pos)} is empty`); return b; };
  for (const n of scenes) if (n >= pr.scenes) throw new Error(`there is no scene ${n + 1}: this pedal has ${pr.scenes}`);
  const aim = (text) => { // "A3 Gain" -> [position, parameter, its limits]
    if (/^nothing$/i.test(text.trim())) return [255, 0, null];
    if (/^patch volume$/i.test(text.trim())) return [12, 0, { name: 'Patch volume', min: 0, max: 100, step: 1 }];
    if (/^patch tempo$/i.test(text.trim())) return [13, 0, { name: 'Patch tempo', min: 40, max: 300, step: 1 }];
    const m = /^\s*([AB][1-6])\s+(.+?)\s*$/i.exec(text); if (!m) throw new Error(`"${text}" is not a target. Write a block and a parameter, e.g. "A3 Gain", or "Patch volume", "Patch tempo", "Nothing"`);
    const b = full(blockOf(m[1])), q = findParam(b.code, m[2]); return [b.pos, q.id, asRead(q, b.values[scenes[0] ?? 0])];
  };
  switch (c.op) {
    case 'set_param': {
      need(c, 'block', 'param', 'value');
      const b = full(blockOf(c.block)), base = findParam(b.code, c.param), timed = base.sync && effect(b.code).params.find((x) => x.syncBy === base.id);
      for (const n of [...scenes].sort((x, y) => x - y)) { // scene 1 first: the others are compared with it
        const v = valueOf(asRead(base, decodePatch(e.raw).blocks[b.pos].values[n]), c.value);
        e.param([n], b.pos, base.id, v);
        if (timed) e.param([n], b.pos, timed.id, v >= 0.5 ? NOTE_DEFAULT : timed.def); // with Sync the time becomes a note length
      }
      return;
    }
    case 'set_power': need(c, 'block', 'on'); e.power([...scenes].sort((x, y) => x - y), full(blockOf(c.block)).pos, c.on); return;
    case 'set_volume': need(c, 'value'); e.volume([...scenes].sort((x, y) => x - y), whole(c.value, 0, 100, 'the volume')); return;
    case 'set_tempo': need(c, 'value'); e.tempo([...scenes].sort((x, y) => x - y), whole(c.value, 40, 300, 'the tempo')); return;
    case 'rename_scene': { need(c, 'name'); const name = ascii(c.name, 7, 'The scene name'); if (scenes.length !== 1) throw new Error('give one scene'); e.sceneName(scenes[0], name); return; }
    case 'rename_patch': need(c, 'name'); if (live) throw new Error('the name of the patch that plays is given when it is saved: use save_patch'); e.name(ascii(c.name, 16, 'The patch name')); return;
    case 'set_effect': { need(c, 'block', 'effect'); const pos = blockOf(c.block), x = findEffect(c.effect, c.category ?? null, p.blocks[pos].empty ? null : p.blocks[pos].category); e.effect(pos, x.code, x.category, effect(x.code).params); return; }
    case 'remove_effect': need(c, 'block'); e.remove(full(blockOf(c.block)).pos); return;
    case 'swap_blocks': { need(c, 'block', 'with'); const a = blockOf(c.block), b = blockOf(c.with); if (a === b) throw new Error('two different blocks are needed'); e.swap(a, b); return; }
    case 'set_routing': need(c, 'type'); e.route(c.type); return;
    case 'set_input': case 'set_output': {
      need(c, 'chain'); const out = c.op === 'set_output', chain = c.chain === 'B' ? 1 : 0;
      const link = p.routing[out ? 'out' : 'in'][chain].source; // B fed by the split or by chain A, A feeding B, B going to the mix: only set_routing changes that
      if (c.source !== undefined && (out ? link === 2 || (chain && p.routing.mix !== null) : link > 4)) throw new Error(`this end of chain ${c.chain} is connected inside the pedal: use set_routing`);
      if (c.source !== undefined) { const v = from(out ? OUT_TARGETS : IN_SOURCES, c.source, out ? 'an output' : 'an input'); if (out ? v === 2 : v === 5 || (v === 6 && !chain)) throw new Error('use set_routing to connect the chains with each other'); e.source(out, chain, v); }
      const now = decodePatch(e.raw).routing[out ? 'out' : 'in'][chain], has = out ? ![2, 3].includes(now.source) : now.source < 5;
      if ((c.level ?? c.channel ?? c.pan) !== undefined && !has) throw new Error(`${now.name} has no level`);
      if (c.level !== undefined) e.io(out, chain, out ? 0 : 1, inside(c.level, -61, 20, 'the level'));
      if (c.channel !== undefined) { if (out) throw new Error('an output has a pan, not a channel'); e.io(out, chain, 0, IN_CH.indexOf(c.channel)); }
      if (c.pan !== undefined) { if (!out) throw new Error('an input has a channel, not a pan'); e.io(out, chain, 1, c.pan); }
      return;
    }
    case 'set_split': case 'set_mix': {
      const mix = c.op === 'set_mix', r = p.routing;
      if (r.serial || r[mix ? 'mix' : 'split'] === null) throw new Error(`this patch has no ${mix ? 'mix' : 'split'}: set_routing first`);
      if (c.place !== undefined) { const at = from([0, 1, 2, 3, 4, 5, 6].map(splitName), c.place, 'a place'); if (mix ? at < (r.split ?? 0) : at > (r.mix ?? 6)) throw new Error('the split must come before the mix'); e[mix ? 'mix' : 'split'](at); }
      if (c.mode !== undefined) { if (mix) throw new Error('only the split has a mode'); e.splitMode(c.mode === 'II' ? 1 : 0); }
      const names = mix ? MIX_LEVELS : SPLIT_LEVELS[decodePatch(e.raw).routing.splitMode === 1 ? 2 : 1];
      for (const [k, v] of Object.entries(c.levels ?? {})) { const at = from(names, k, 'a level'), [a, b] = NODE_LIMITS[names[at].split(' ')[0]]; e[mix ? 'mixParam' : 'splitParam'](at, inside(v, a, b, names[at])); }
      return;
    }
    case 'set_footswitch': {
      need(c, 'footswitch'); const n = c.footswitch - 1; if (n >= pr.footswitches) throw new Error(`this pedal has ${pr.footswitches} footswitches`);
      const slots = c.job !== undefined ? low(c.job) === 'blocks on / off' : c.blocks !== undefined || isSlotFunction(e.fs.b[n]);
      if (!slots) { need(c, 'job'); if (c.blocks) throw new Error('blocks go with the job "Blocks on / off"'); const jobs = JOBS(pr); e.footswitch(n, jobs[from(jobs.map(fsName), c.job, 'a job')]); return; }
      if (!isSlotFunction(e.fs.b[n])) e.footswitch(n, 'slots');
      if (c.blocks) { const want = new Set(c.blocks.map((x) => full(blockOf(x)).pos)), at = pr.ctrl(n); for (let q = 0; q < 12; q++) if ((e.ct.b[at + q] === 1) !== want.has(q)) e.footswitchSlot(n, q, want.has(q)); }
      return;
    }
    case 'set_knob': { need(c, 'knob', 'target'); if (!pr.quickKnobs) throw new Error('this pedal has no quick knobs'); const [pos, id] = aim(c.target); e.quick(c.knob - 1, pos, id); return; }
    case 'set_exp': {
      need(c, 'pedal'); const n = c.pedal - 1, X = pr.ex; if (n >= X.pedals) throw new Error(`this pedal has ${X.pedals} expression pedals`);
      const now = p.exp[n].targets; let t = c.target_no === undefined ? undefined : c.target_no - 1;
      if (t === undefined) { t = now.findIndex((x) => x.pos > 13); if (t < 0 || c.target === undefined) throw new Error('say which target with "target_no"'); }
      let lim;
      if (c.target !== undefined) { const [pos, id, q] = aim(c.target); lim = q; e.target(n, t, pos, id, q?.min ?? 0, q?.max ?? 100); if (!q) return; } else { const x = now[t]; if (x.pos > 13) throw new Error(`target ${t + 1} moves nothing yet: give a "target"`); lim = x.pos === 12 ? aim('Patch volume')[2] : x.pos === 13 ? aim('Patch tempo')[2] : asRead(effect(p.blocks[x.pos].code)?.params.find((q) => q.id === x.param) ?? { name: 'Value', min: 0, max: 100, step: 1 }, p.blocks[x.pos].values[scenes[0] ?? 0]); }
      if (c.heel !== undefined) e.targetRange(n, t, 0, valueOf(lim, c.heel));
      if (c.toe !== undefined) e.targetRange(n, t, 1, valueOf(lim, c.toe));
      if (c.auto_off !== undefined) { if (decodePatch(e.raw).exp[n].targets[t].pos > 11) throw new Error('auto-off works on blocks only'); e.autoOff(n, t, c.auto_off); }
      return;
    }
    default: throw new Error('unknown change');
  }
}
export { EMPTY };
