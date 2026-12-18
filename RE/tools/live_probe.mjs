// Live edit test on ONE patch that must be empty. Nothing is saved: opening another patch brings the stored one back.
//   node live_probe.mjs A59-5
// Prints which bytes of the patch every command changes, as section@offset.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { live } from '../../app/js/live.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { setLibrary, allEffects } from '../../app/js/library.js';

setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const m = /^A(\d+)-([1-5])$/.exec(process.argv[2] ?? ''), target = m ? (m[1] - 1) * 5 + +m[2] - 1 : -1;
if (target < 0 || target > 299) throw new Error('give the empty test patch, for example A59-5');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const diff = (a, b) => { const o = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) o.push(`${i}:${a[i]}>${b[i]}`); return o; };
const close = await openPort(['--live']);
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
  let scene = await link.currentScene();
  const all = allEffects(), fx = (n) => all.find((x) => x.name === n), od = fx('Green Drive'), pp = fx('Ping-Pong');
  const SEC = [[0, 0]]; { const d = new DataView(raw.buffer, raw.byteOffset); SEC.length = 0; for (let o = 0; o + 8 <= raw.length; o += 8 + d.getUint32(o + 4, true)) SEC.push([o + 8, d.getUint32(o, true)]); }
  const where = (i) => { const [o, t] = SEC.filter(([x]) => x <= i).at(-1); return `${t}@${i - o}`; };
  link.dev.addEventListener('notify', (e) => { if (e.detail.cmd !== 0x01000000) console.log(`      pushed ${e.detail.cmd.toString(16)} ${Buffer.from(e.detail.payload).toString('hex').slice(0, 60)}`); });
  const go = async (what, message) => {
    if (await link.currentIndex() !== target) throw new Error('the active patch changed: someone touched the pedal');
    await link.dev.send(...message); await wait(300);
    const now = await link.readPatch(target), d = diff(raw, now).map((x) => { const [i, v] = x.split(':'); return `${where(+i)}:${v}`; });
    console.log(what.padEnd(34), d.slice(0, 26).join(' '), d.length > 26 ? `… ${d.length}` : ''); raw = now;
  };
  await go('Green Drive slot 1', live.model(1, od.category, od.code)); await go('Ping-Pong slot 2', live.model(2, pp.category, pp.code));
  await go('footswitch jobs', live.footswitches([27, 28, 29, 33, 255, 13, 18])); await go('FS4 switches A2 + A3', live.footswitchSlots(3, [0, 1, 1]));
  await go('quick knob 1 = A2 gain', live.quick(0, 1, od, 0)); await go('quick knob 2 = patch volume', live.quick(1, 12)); await go('quick knob 1 = nothing', live.quick(0, 255));
  await go('quick knob 3 = A2 tone', live.quick(2, 1, od, 1));
  await go('EXP: bytes 0,2 = A2 gain', live.expTarget(0, 2, 1, od, 0)); await go('EXP: bytes 1,0 = A3 time', live.expTarget(1, 0, 2, pp, 1)); await go('EXP range 1,0', live.expRange(1, 0, 30, 70, 0, true, 600));
  await go('EXP: bytes 2,1 = volume', live.expTarget(2, 1, 12)); await go('EXP: bytes 0,2 = nothing', live.expTarget(0, 2, 255));
  await go('move: A2 <-> A5', live.order([0, 4, 2, 3, 1, 5, 6, 7, 8, 9, 10, 11]));
  await go('input B = Input', live.source(false, 1, 0)); await go('input A right jack', live.ioParam(false, 0, 0, 1)); await go('input A level -6', live.ioParam(false, 0, 1, -6));
  await go('output A = unbalanced', live.source(true, 0, 4)); await go('output A pan 20', live.ioParam(true, 0, 1, 20)); await go('output A = all', live.source(true, 0, 0));
  await go('split before A3', live.node(false, 2)); await go('mix before A6', live.node(true, 5)); await go('split mode 1', live.splitMode(1)); await go('split param 0 = 80', live.nodeParam(false, 0, 80)); await go('mix param 1 = 10', live.nodeParam(true, 1, 10));
  await go('mix none (Y)', live.node(true, 255)); await go('split none', live.node(false, 255)); await go('input B = chain A', live.source(false, 1, 5)); await go('input B = none', live.source(false, 1, 6));
  link.editing = false;
  await link.readPatch(home); await wait(500);
  console.log('stored patch unchanged:', same(stored, await link.readPatch(target)));
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally {
  if (link) { link.editing = false; if (home !== undefined) await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message)); link.close(); }
  close();
}
