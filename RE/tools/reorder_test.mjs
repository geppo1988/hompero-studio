// Reorder and "put a patch file" (app 0.1.8) on a real Stage, through the app's own code (reorder.js, StageLink.restorePatch).
//   node reorder_test.mjs A59-5 [--leave A01-1]
// A59-5 and its neighbour (an empty place in the same bank) must be empty. Steps, every one checked by reading back:
//   1. put a real patch (A01-1 of the 12-17 backup) into A59-5        (= Put a patch file on the pedal)
//   2. swap A59-5 with the empty neighbour                             (= Reorder, Swap, Apply)
//   3. put everything back                                             (= Put everything back)
//   4. make A59-5 empty again with its own bytes as read at the start
// At the end both places hold what they had (as samePatch compares: the pedal sets a few bytes of its own on every write), and the pedal is back on the patch it started on. Nothing else is touched.
import { readFileSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink, samePatch } from '../../app/js/link.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary } from '../../app/js/library.js';
import { ReorderPlan, applyPlan, putBack } from '../../app/js/reorder.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), test = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (test < 0 || test > 299) throw new Error('give the empty test patch, for example A59-5');
const empty = (raw) => decodePatch(raw).blocks.every((b) => b.empty);
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); console.log(`  ok: ${what}`); };
const close = await openPort(['--live', '--write-to', [test, test % 5 ? test - 1 : test + 1].join(',')]); // the bridge passes whole-patch writes only to these two places
let link, home, t0, n0, raw0, rawN;
try {
  link = await StageLink.connect((t) => console.log('log:', t), null);
  home = link.index; console.log(`start on ${patchLabel(home)}`);
  const kept = readFileSync(new URL(`../../backups/2026-12-17_first/raw/${String(home).padStart(3, '0')}.bin`, import.meta.url));
  if (!same(link.first, kept) && !(process.argv.includes('--leave') && process.argv[process.argv.indexOf('--leave') + 1] === patchLabel(home))) {
    home = undefined; throw new Error('the active patch differs from the backup: run again with --leave <patch> if that is fine');
  }
  const names = await link.patchNames();
  raw0 = await link.readPatch(test);
  if (!empty(raw0)) throw new Error(`${patchLabel(test)} is not empty`);
  const bank = Math.floor(test / 5) * 5;
  const nb = test % 5 ? test - 1 : test + 1, rn = await link.readPatch(nb); // the only other place the bridge lets through
  if (empty(rn)) { n0 = nb; rawN = rn; } else throw new Error(`${patchLabel(nb)} is not empty: nothing written`);
  console.log(`test places: ${patchLabel(test)} "${names[test]}" and ${patchLabel(n0)} "${names[n0]}", both empty`);
  const real = new Uint8Array(readFileSync(new URL('../../backups/2026-12-17_first/raw/000.bin', import.meta.url)));
  const realName = decodePatch(real).name;
  link.editing = true; t0 = Date.now();

  console.log(`1. put "${realName}" (A01-1 of the 12-17 backup) into ${patchLabel(test)}`);
  let s = Date.now(); await link.restorePatch(test, real); const one = Date.now() - s;
  check(samePatch(real, await link.readPatch(test)), `${patchLabel(test)} holds ${realName} (${one} ms)`);
  check((await link.patchNames())[test] === realName, `the list says ${realName}`);

  console.log(`2. reorder: swap ${patchLabel(test)} and ${patchLabel(n0)}`);
  const plan = new ReorderPlan(300, 5); plan.swap(test, n0);
  const io = { read: (i) => link.readPatch(i), write: (i, raw) => link.restorePatch(i, raw) };
  s = Date.now(); const r = await applyPlan(plan.changes(), io);
  check(!r.error, `applied without error${r.error ? `: ${r.error.message}` : ''} (${Date.now() - s} ms for ${r.written.length} writes)`);
  check(samePatch(real, await link.readPatch(n0)) && empty(await link.readPatch(test)), `${patchLabel(n0)} holds ${realName}, ${patchLabel(test)} is empty`);
  const after = await link.patchNames();
  check(after[n0] === realName && after[test] === names[n0], 'the list agrees');

  console.log('3. put everything back');
  check(await putBack(r, io) === 2, 'two places written back');
  check(samePatch(real, await link.readPatch(test)) && empty(await link.readPatch(n0)), `${patchLabel(test)} holds ${realName} again, ${patchLabel(n0)} empty`);

  console.log(`4. ${patchLabel(test)} back to its own empty bytes`);
  await link.restorePatch(test, raw0);
  // Exact bytes are not possible: a written place gets section 1 byte 0 = 3 (was 2) and three unused bytes 255 -> 0 in section 2,
  // set by the pedal itself (seen 2026-12-20). samePatch leaves out exactly those: blocks, values, scenes and name must match.
  check(samePatch(raw0, await link.readPatch(test)) && samePatch(rawN, await link.readPatch(n0)) && empty(await link.readPatch(test)) && empty(await link.readPatch(n0)), 'both places empty again, same content as at the start');
  const end = await link.patchNames();
  check(end[test] === names[test] && end[n0] === names[n0] && end.every((x, i) => x === names[i]), 'all 300 names as at the start');
  console.log(`PASS in ${Math.round((Date.now() - t0) / 1000)} s`);
} finally {
  if (link && home !== undefined) { try { await link.readPatch(home); console.log(`back on ${patchLabel(home)}`); } catch (e) { console.log('could not go back:', e.message); } }
  close();
}
