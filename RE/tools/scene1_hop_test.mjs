// Crash of 2026-12-19: a new effect sent while the Stage played scene 3 stopped the firmware ("SceneNum == SCENE_1",
// PresetInterface.c line 2279, V1.7.0). The app now sends patch-wide changes in scene 1 and goes back (link.js, WIDE).
// This test does exactly that on ONE empty patch, nothing saved:
//   node scene1_hop_test.mjs A59-5 [--leave A60-1]
// scene 3 -> Digital Octa at the end of the chain -> must still be in scene 3, patch as predicted -> remove it -> back home.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary, allEffects, effect } from '../../app/js/library.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), target = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (target < 0 || target > 299) throw new Error('give the empty test patch, for example A59-5');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const close = await openPort(['--live']);
let link, home;
try {
  link = await StageLink.connect((t) => console.log('log:', t), null);
  home = link.index; console.log(`start on ${patchLabel(home)}`);
  const kept = readFileSync(new URL(`../../backups/2026-12-17_first/raw/${String(home).padStart(3, '0')}.bin`, import.meta.url));
  const leave = process.argv[process.argv.indexOf('--leave') + 1];
  if (!same(link.first, kept) && process.argv.includes('--leave') && leave === patchLabel(home)) {
    mkdirSync(new URL('../../backups/edits/', import.meta.url), { recursive: true });
    const f = `${leave}_edited_${new Date().toISOString().slice(0, 16).replace(':', '')}.bin`;
    writeFileSync(new URL(`../../backups/edits/${f}`, import.meta.url), link.first); console.log('copy of the edited patch:', f);
  } else if (!same(link.first, kept)) { home = undefined; throw new Error('the active patch has unsaved changes: run again with --leave <patch> if they may go'); }
  let raw = await link.readPatch(target); await wait(400);
  if (decodePatch(raw).blocks.some((b) => !b.empty)) throw new Error(`${patchLabel(target)} is not empty`);
  if (await link.currentIndex() !== target) throw new Error('the pedal did not go to the test patch');
  link.editing = true;
  await link.goScene(2);
  if (await link.currentScene() !== 2) throw new Error('the pedal did not go to scene 3');
  console.log(`on ${patchLabel(target)}, scene 3`);
  const oct = allEffects().find((x) => x.name === 'Digital Octa');
  for (const [what, fn] of [['Digital Octa at the end, in scene 3', (e) => e.effect(11, oct.code, oct.category, effect(oct.code).params)], ['remove it again, in scene 3', (e) => e.remove(11)]]) {
    const e = link.editor(raw, 2); fn(e);
    console.log(`${what}: ${[...e.out.keys()].join(' ')}`);
    await link.push(e.out, 2); await wait(600);
    const scene = await link.currentScene(); if (scene !== 2) throw new Error(`after "${what}" the pedal is in scene ${scene + 1}`);
    const now = await link.readPatch(target), a = decodePatch(now).blocks[11], b = decodePatch(e.raw).blocks[11];
    if (a.code !== b.code || a.empty !== b.empty) throw new Error(`after "${what}" place 12 holds ${a.code} (expected ${b.code})`);
    if (await link.currentScene() !== 2) throw new Error('reading the patch moved the pedal out of scene 3');
    raw = now; console.log(`  ok: still scene 3, place 12 = ${a.empty ? 'empty' : effect(a.code).name}`);
  }
  console.log('PASS: no crash, scene 3 kept, effect in and out');
} finally {
  if (link && home !== undefined) { try { await link.readPatch(home); console.log(`back on ${patchLabel(home)}`); } catch (e) { console.log('could not go back:', e.message); } }
  close();
}
