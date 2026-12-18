// SAVE test on ONE patch that must be empty: puts an effect, saves, reads the stored patch, empties it and saves again.
// The owner agreed on A59-5 only (2026-12-17).
//   node save_test.mjs A59-5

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
const close = await openPort(['--live', '--save-to', String(target)]);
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

  const all = allEffects(), fx = (n) => all.find((x) => x.name === n), od = fx('Green Drive'), pp = fx('Ping-Pong'), params = (x) => effect(x.code).params;
  const away = async () => { await link.readPatch(home); await wait(500); };
  link.dev.addEventListener('notify', (e) => { if (e.detail.cmd === 0x03000003) console.log('      pushed 3000003', e.detail.payload[0]); });
  if (await link.currentScene()) await link.goScene(0);
  const e = link.editor(raw, 0); e.effect(1, od.code, od.category, effect(od.code).params); e.param([0], 1, 0, 73); e.quick(0, 1, 0); await link.push(e.out); await wait(300);
  const made = await link.readPatch(target);
  const kept2 = await link.savePatch(target, 'Save test'); console.log('saved; edit buffer bytes changed by the save:', diff(made, kept2).length);
  await away(); const flash = await link.readPatch(target), p = decodePatch(flash); await wait(400);
  console.log('after leaving and coming back:', p.name, effect(p.blocks[1].code)?.name, p.blocks[1].values[0][0], '| equal to what was saved:', same(kept2, flash), diff(kept2, flash).slice(0, 8).join(' '));
  // Back to empty.
  const c = link.editor(flash, 0); c.quick(0, 255, 0); c.remove(1); await link.push(c.out); await wait(300);
  await link.savePatch(target, 'Empty'); await away(); const end = await link.readPatch(target), q = decodePatch(end); await wait(400);
  console.log('emptied:', q.name, 'effects', q.blocks.filter((b) => !b.empty).length, '| bytes different from the original:', diff(stored, end).join(' ') || 'none');
  const others = await link.patchNames(), was = JSON.parse(readFileSync(new URL('../../backups/2026-12-17_first/names.json', import.meta.url)));
  console.log('names that differ from the backup:', others.map((n, i) => (n !== was[i] ? `${patchLabel(i)} ${was[i]} > ${n}` : '')).filter(Boolean).join(', ') || 'none');
  link.editing = false; await link.readPatch(home);
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally {
  if (link) { link.editing = false; if (home !== undefined) await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message)); link.close(); }
  close();
}
