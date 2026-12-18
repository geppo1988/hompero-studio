// Live edit test on ONE patch that must be empty. Nothing is saved: opening another patch brings the stored one back.
//   node live_test.mjs A59-5
// After every command the whole patch is read again and compared with what PatchEditor predicts. The first surprise stops the test.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary, allEffects, effect } from '../../app/js/library.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), target = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (target < 0 || target > 299) throw new Error('give the empty test patch, for example A59-5');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const diff = (a, b) => { const o = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) o.push(`${i}:${a[i]}>${b[i]}`); return o; };
const close = await openPort(['--live']);
let link, home;
try {
  link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null);
  home = link.index; console.log(`start on ${patchLabel(home)}`);
  // Leaving a patch drops its unsaved edits: go on only if it is equal to the backup.
  const kept = readFileSync(new URL(`../../backups/2026-12-17_first/raw/${String(home).padStart(3, '0')}.bin`, import.meta.url));
  // --leave A60-1: the owner agreed to lose the unsaved edits of that patch. A copy is kept in backups/edits.
  const leave = process.argv[process.argv.indexOf('--leave') + 1];
  if (!same(link.first, kept) && process.argv.includes('--leave') && leave === patchLabel(home)) {
    mkdirSync(new URL('../../backups/edits/', import.meta.url), { recursive: true });
    const f = `${leave}_edited_${new Date().toISOString().slice(0, 16).replace(':', '')}.bin`;
    writeFileSync(new URL(`../../backups/edits/${f}`, import.meta.url), link.first); console.log('copy of the edited patch:', f);
  } else if (!same(link.first, kept)) { home = undefined; throw new Error(`the active patch has changes that are not in the backup: ${diff(link.first, kept).slice(0, 12).join(' ')}`); }
  const stored = await link.readPatch(target); await wait(400);
  let raw = stored; const p0 = decodePatch(raw);
  if (p0.blocks.some((b) => !b.empty)) throw new Error(`${patchLabel(target)} is not empty: ${p0.name}`);
  if (await link.currentIndex() !== target) throw new Error('the pedal did not go to the test patch');
  console.log(`on ${patchLabel(target)} "${p0.name}", no effects`);
  link.editing = true;
  let scene = await link.currentScene();
  const all = allEffects(), fx = (n) => all.find((x) => x.name === n), od = fx('Green Drive'), pp = fx('Ping-Pong'), params = (x) => effect(x.code).params;
  const view = (p) => [p.scenes, p.blocks, p.footswitches, p.quick.map((q) => (q.pos > 13 ? 255 : [q.pos, q.pos < 12 && q.param])), p.exp.map((e) => e.targets.map((t) => (t.pos > 13 ? 255 : { ...t, param: t.pos < 12 && t.param }))), p.routing.split, p.routing.mix, p.routing.splitMode, [...p.routing.in, ...p.routing.out].map((x) => [x.source, x.name, Number.isFinite(x.a) && x.source < 5 && x.a, x.source < 5 && x.b])];
  // Exactly what the app does: LiveEditor predicts and writes the messages, link.push sends them.
  const step = async (what, fn, loose = false) => {
    if (await link.currentIndex() !== target) throw new Error('the active patch changed: someone touched the pedal');
    const e = link.editor(raw, scene); fn(e); await link.push(e.out); await wait(300);
    const now = await link.readPatch(target), d = diff(e.raw, now), P = decodePatch(now), Q = decodePatch(e.raw);
    const alike = JSON.stringify(view(P)) === JSON.stringify(view(Q));
    console.log(`${alike ? (d.length ? 'ok (extra)' : 'ok        ') : 'DIFFERENT '} ${what}`, d.length ? d.slice(0, 12).join(' ') : '');
    raw = now; if (!alike) console.log('      want', JSON.stringify(view(Q)).slice(-230), '\n      read', JSON.stringify(view(P)).slice(-230));
    if (!alike && !loose) throw new Error(`unexpected result of "${what}"`);
  };
  const go = async (n) => { await link.goScene(n); scene = await link.currentScene(); raw = await link.readPatch(target); console.log(`scene ${scene + 1}`); if (scene !== n) throw new Error('scene not reached'); };
  if (scene) await go(0);
  const jobs = process.argv.includes('--jobs');
  if (!jobs) {
  await step('Green Drive in A2', (e) => e.effect(1, od.code, od.category, params(od)));
  await step('Ping-Pong in B3', (e) => e.effect(8, pp.code, pp.category, params(pp)), true); // split and mix open by themselves
  await step('S1 gain 80', (e) => e.param([0], 1, 0, 80));
  await step('S1 drag of a knob, 40 values', (e) => { for (let v = 0; v < 40; v++) e.param([0], 1, 1, v); });
  for (let v = 20; v < 60; v++) { const e = link.editor(raw, scene); e.param([0], 1, 2, v); raw = e.raw; link.push(e.out); await wait(16); } // a real drag: one change per frame
  await step('S1 after a fast drag', (e) => e.param([0], 1, 2, 60));
  await step('S1 sync on, 1/8D', (e) => { e.param([0], 8, 6, 1); e.param([0], 8, 1, 8); });
  await go(1);
  await step('S2 gain 25', (e) => e.param([1], 1, 0, 25)); await step('S2 drive off', (e) => e.power([1], 1, false));
  await step('S2 volume 66', (e) => e.volume([1], 66)); await step('S2 tempo 133', (e) => e.tempo([1], 133)); await step('S2 name', (e) => e.sceneName(1, 'Lead'));
  await step('S2 volume like S1', (e) => e.volume([1], 100)); await step('S2 tempo like S1', (e) => e.tempo([1], 120));
  await step('S2 gain back to 80', (e) => e.param([1], 1, 0, 80)); await step('S2 drive on again', (e) => e.power([1], 1, true));
  await go(0);
  await step('S1 gain 55', (e) => e.param([0], 1, 0, 55)); await step('S1 volume 40', (e) => e.volume([0], 40)); await step('S1 delay off', (e) => e.power([0], 8, false));
  await step('replace A2 by Ping-Pong', (e) => e.effect(1, pp.code, pp.category, params(pp)));
  await step('remove A2', (e) => e.remove(1)); await step('remove B3', (e) => e.remove(8));
  } else {
    await step('Green Drive in A2', (e) => e.effect(1, od.code, od.category, params(od))); await step('Ping-Pong in A3', (e) => e.effect(2, pp.code, pp.category, params(pp)));
    await step('FS4 switches A2', (e) => e.footswitchSlot(3, 1, true)); await step('FS1 = scene 1', (e) => e.footswitch(0, 27)); await step('FS5 switches A3', (e) => e.footswitchSlot(4, 2, true));
    await step('knob 1 = A2 gain', (e) => e.quick(0, 1, 0)); await step('knob 2 = volume', (e) => e.quick(1, 12, 0)); await step('knob 3 = A3 mix', (e) => e.quick(2, 2, 0));
    await step('EXP 1 target 1 = A2 tone', (e) => e.target(0, 0, 1, 1, 0, 100)); await step('heel 20', (e) => e.targetRange(0, 0, 0, 20));
    await step('EXP 3 target 2 = A3 time', (e) => e.target(2, 1, 2, 1, 20, 4000)); await step('EXP 2 target 1 = tempo', (e) => e.target(1, 0, 13, 0, 40, 300));
    await step('A2 <-> A5', (e) => e.swap(1, 4)); await step('A5 <-> A3', (e) => e.swap(4, 2)); await step('A3 <-> B4', (e) => e.swap(2, 9), true); // the first block on B: the pedal opens split and mix by itself
    await step('S1 gain at its new place', (e) => e.param([0], 9, 0, 71));
    await step('knob 1 = nothing', (e) => e.quick(0, 255, 0)); await step('EXP 1 target 1 = nothing', (e) => e.target(0, 0, 255, 0, 0, 100));
    const T = ['Parallel', 'Serial', 'Split-Mix', 'Y-A/B', 'A/B-Y'];
    for (const x of T) for (const y of T) if (x !== y) { await step(`route ${x}`, (e) => e.route(x), true); await step(`route ${x} -> ${y}`, (e) => e.route(y), true); }
    await step('Split-Mix', (e) => e.route('Split-Mix')); await step('split to A2', (e) => e.split(1)); await step('mix to the end', (e) => e.mix(6)); await step('split level A 80', (e) => e.splitParam(0, 80)); await step('mix pan 10', (e) => e.mixParam(1, 10));
    await step('input A level -6', (e) => e.io(false, 0, 1, -6)); await step('output A FX send', (e) => e.source(true, 0, 1)); await step('output A all', (e) => e.source(true, 0, 0));
    await step('EXP 1 target 1 = B4 tone', (e) => e.target(0, 0, 9, 1, 0, 100)); await step('auto-off', (e) => e.autoOff(0, 0, true), true);
  }
  link.editing = false;
  await link.readPatch(home); await wait(500);
  console.log('stored patch unchanged:', same(stored, await link.readPatch(target)));
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally {
  if (link) { link.editing = false; if (home !== undefined) await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message)); link.close(); }
  close();
}
