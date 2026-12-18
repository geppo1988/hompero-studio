// Undo test on ONE empty patch, as the app does it: every change is live (nothing saved), then undone one by one with undo.js.
//   node undo_test.mjs A59-5 [--leave A60-1 <copy.bin>]
// After every change and every undo the patch is read again: an undo must bring back exactly the patch before that change.
import { readFileSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink, samePatch } from '../../app/js/link.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary, allEffects, effect } from '../../app/js/library.js';
import { undoOn } from '../../app/js/undo.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), target = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (target < 0 || target > 299) throw new Error('give the empty test patch, for example A59-5');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const diff = (a, b) => { const o = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) o.push(`${i}:${a[i]}>${b[i]}`); return o; };
const close = await openPort(['--live']);
let link, home, stored;
try {
  link = await StageLink.connect((t) => console.log('log:', t), globalThis.blePorts ?? null);
  home = link.index; console.log(`start on ${patchLabel(home)}`);
  // leaving a patch drops its unsaved edits: only with --leave <label> <copy>, and the copy must be this very buffer
  const i = process.argv.indexOf('--leave');
  if (i < 0 || process.argv[i + 1] !== patchLabel(home) || Buffer.compare(Buffer.from(link.first), readFileSync(process.argv[i + 2])) !== 0) { home = undefined; throw new Error('the active patch may have unsaved edits: give --leave <patch> <copy of it>'); }
  stored = await link.readPatch(target); await wait(400);
  let raw = stored; const p0 = decodePatch(raw);
  if (p0.blocks.some((b) => !b.empty)) throw new Error(`${patchLabel(target)} is not empty: ${p0.name}`);
  if (await link.currentIndex() !== target) throw new Error('the pedal did not go to the test patch');
  link.editing = true;
  let scene = await link.currentScene();
  if (scene) { await link.goScene(0); scene = await link.currentScene(); raw = await link.readPatch(target); }
  console.log(`on ${patchLabel(target)} "${p0.name}", scene ${scene + 1}`);
  const all = allEffects(), fx = (n) => all.find((x) => x.name === n), od = fx('Green Drive'), pp = fx('Ping-Pong'), params = (x) => effect(x.code).params;
  const history = [];
  const check = async (what, want) => {
    if (await link.currentIndex() !== target) throw new Error('the active patch changed: someone touched the pedal');
    await wait(300); const now = await link.readPatch(target);
    // a shorter scene name: the pedal ends it with 0 but keeps the old letters after it (same name on screen)
    const tail = (i) => want[i] === 0 && [...want.subarray(Math.max(0, i - 8), i)].includes(0);
    const ok = samePatch(now, want) || (JSON.stringify(decodePatch(now)) === JSON.stringify(decodePatch(want)) && diff(want, now).every((x) => tail(+x.split(':')[0])));
    console.log(`${ok ? 'ok        ' : 'DIFFERENT '} ${what}`, ok ? '' : diff(want, now).slice(0, 12).join(' '));
    if (!ok && process.env.DUMP) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.DUMP + '_want.bin', want); writeFileSync(process.env.DUMP + '_now.bin', now); }
    raw = now; if (!ok) throw new Error(`unexpected result of "${what}"`);
  };
  const change = async (what, fn) => { history.push({ what, raw }); const e = link.editor(raw, scene); fn(e); await link.push(e.out); await check(what, e.raw); };
  const undo = async () => {
    const u = history.pop(), e = link.editor(raw, scene);
    if (process.env.DUMP) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.DUMP + '_from.bin', raw); writeFileSync(process.env.DUMP + '_to.bin', u.raw); }
    const r = undoOn(e, u.raw, scene);
    if (!r) throw new Error(`undo.js: "${u.what}" cannot be undone live`);
    await link.push(e.out);
    if (r === 'scene') { await wait(300); raw = await link.readPatch(target); console.log(`ok (scene) undo ${u.what}`); return; }
    await check(`undo ${u.what}`, u.raw);
  };
  await change('Green Drive in A2', (e) => e.effect(1, od.code, od.category, params(od)));
  await change('gain 80', (e) => e.param([0], 1, 0, 80));
  await change('drive off', (e) => e.power([0], 1, false));
  await change('Ping-Pong in A4', (e) => e.effect(3, pp.code, pp.category, params(pp)));
  await change('A2 <-> A4', (e) => e.swap(1, 3));
  await change('FS1 = scene 1', (e) => e.footswitch(0, 27));
  await change('knob 1 = A4 gain', (e) => e.quick(0, 3, 0));
  await change('volume 60', (e) => e.volume([0], 60));
  await change('scene 1 name', (e) => e.sceneName(0, 'Undo'));
  await change('Serial', (e) => e.route('Serial'));
  await change('replace A2 by Green Drive', (e) => e.effect(1, od.code, od.category, params(od)));
  while (history.length) await undo();
  console.log('back to the empty patch:', samePatch(raw, stored), samePatch(raw, stored) ? '' : diff(stored, raw).slice(0, 40).join(' '));
  link.editing = false;
} catch (e) { console.log('STOPPED:', e.message, process.env.DUMP ? e.stack : ''); process.exitCode = 1; } finally {
  if (link) {
    link.editing = false;
    if (home !== undefined) {
      await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message));
      if (stored) { await wait(500); const t = await link.readPatch(target); console.log('stored test patch unchanged:', Buffer.compare(Buffer.from(t), Buffer.from(stored)) === 0); await link.readPatch(home); console.log('back on', patchLabel(home)); }
    }
    link.close();
  }
  close();
}
