// RESTORE test on ONE patch that must be empty: writes whole patches from the backup, reads them back, then writes the empty one.
// The owner agreed on A59-5 only (2026-12-17).
//   node restore_test.mjs A59-5

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary, allEffects, effect } from '../../app/js/library.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), target = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (target !== 294) throw new Error('only A59-5 is allowed');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const diff = (a, b) => { const o = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) o.push(`${i}:${a[i]}>${b[i]}`); return o; };
const close = await openPort(['--live', '--write-to', String(target)]);
let link, home;
try {
  link = await StageLink.connect((t) => console.log('log:', t));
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

  const file = (i) => new Uint8Array(readFileSync(new URL(`../../backups/2026-12-17_first/raw/${String(i).padStart(3, '0')}.bin`, import.meta.url)));
  link.dev.addEventListener('notify', (e) => console.log(`      pushed ${e.detail.cmd.toString(16)} ${Buffer.from(e.detail.payload).toString('hex').slice(0, 40)}`));
  const away = async () => { await link.readPatch(home); await wait(500); };
  const write = async (what, image, from) => {
    if (from === 'other') await away();
    let note = 'read back equal';
    try { await link.restorePatch(target, image); } catch (e) { if (!/something else/.test(e.message)) throw e; note = `DIFFERENT ${diff(image, await link.readPatch(target)).slice(0, 16).join(' ')}`; }
    await away(); const flash = await link.readPatch(target); await wait(400);
    console.log(`${what}: ${note}; stored: ${decodePatch(flash).name}, ${same(image, flash) ? 'equal byte by byte' : `DIFFERENT ${diff(image, flash).slice(0, 16).join(' ')}`}`);
  };
  await write('empty original, from another patch', file(294), 'other');
  await write('copy of A01-2, from another patch', file(1), 'other');
  await write('copy of A02-2 (while it is the active patch)', file(6));
  await write('empty original again', file(294), 'other');
  const others = await link.patchNames(), was = JSON.parse(readFileSync(new URL('../../backups/2026-12-17_first/names.json', import.meta.url)));
  console.log('names that differ from the backup:', others.map((n, i) => (n !== was[i] ? `${patchLabel(i)} ${was[i]} > ${n}` : '')).filter(Boolean).join(', ') || 'none');
  link.editing = false; await link.readPatch(home);
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally {
  if (link) { link.editing = false; if (home !== undefined) await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message)); link.close(); }
  close();
}
