// Finds the per-scene "own value" flags (section 5, offsets 6080-6398) on ONE patch that must be empty. Nothing is saved: opening another patch brings the stored one back.
//   node scene_flags.mjs A59-5
// After every command the whole patch is read again and compared with what PatchEditor predicts. The first surprise stops the test.
import { readFileSync } from 'node:fs';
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
  if (!same(link.first, kept)) { home = undefined; throw new Error(`the active patch has changes that are not in the backup: ${diff(link.first, kept).slice(0, 12).join(' ')}`); }
  const stored = await link.readPatch(target); await wait(400);
  let raw = stored; const p0 = decodePatch(raw);
  if (p0.blocks.some((b) => !b.empty)) throw new Error(`${patchLabel(target)} is not empty: ${p0.name}`);
  if (await link.currentIndex() !== target) throw new Error('the pedal did not go to the test patch');
  console.log(`on ${patchLabel(target)} "${p0.name}", no effects`);
  link.dev.editing = true;
  const S5 = 252, od = allEffects().find((x) => x.name === 'Green Drive'), dv = (r) => new DataView(r.buffer, r.byteOffset);
  const go = async (what, message) => {
    if (await link.currentIndex() !== target) throw new Error('the active patch changed: someone touched the pedal');
    await link.dev.send(...message); await wait(250);
    const now = await link.readPatch(target), out = [];
    for (let i = 0; i < now.length; i++) if (now[i] !== raw[i]) { const o = i - S5; out.push(o >= 6080 && o < 6399 ? `FLAG ${o}:${raw[i]}>${now[i]}` : o >= 6000 && o < 6060 ? `pow s${Math.floor((o - 6000) / 12) + 1}b${(o - 6000) % 12}` : o >= 6060 && o < 6080 ? `${o < 6070 ? 'vol' : 'bpm'}${((o - 6060) % 10 >> 1) + 1}=${now[i]}` : o >= 0 && o < 6000 ? null : `@${o}:${raw[i]}>${now[i]}`); }
    console.log(what.padEnd(34), out.filter(Boolean).join(' ')); raw = now;
  };
  const v = (s, p, q) => dv(raw).getFloat32(S5 + 4 * ((s * 12 + p) * 25 + q), true), vals = (p) => [0, 1, 2, 3, 4].map((s) => `S${s + 1} ${[0, 1, 2].map((q) => Math.round(v(s, p, q))).join('/')}`).join('  ');
  console.log('flags at start', Buffer.from(raw.subarray(S5 + 6080, S5 + 6399)).toString('hex'));
  for (const s of [0, 1, 11]) await go(`model slot ${s}`, live.model(s, od.category, od.code));
  await go('S1 param 0 slot 0', live.param(0, 0, 11));
  await go('S1 slot 0 off', live.power(0, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]));
  for (const s of [1, 2, 4]) {
    await go(`scene ${s + 1}`, live.scene(s));
    for (const [p, q] of [[0, 0], [0, 1], [1, 0], [11, 2]]) await go(`S${s + 1} slot ${p} param ${q}`, live.param(p, q, 20 + s));
    await go(`S${s + 1} slot 11 off`, live.power(s, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    await go(`S${s + 1} volume`, live.volume(s, 50 + s)); await go(`S${s + 1} tempo`, live.tempo(s, 100 + s));
  }
  console.log('slot 0:', vals(0)); console.log('slot 11:', vals(11));
  await go('scene 1', live.scene(0)); await go('S1 slot 11 param 0 = 77', live.param(11, 0, 77)); console.log('slot 11:', vals(11));
  await go('S1 volume', live.volume(0, 33)); await go('scene 4', live.scene(3)); console.log('slot 11:', vals(11));
  await go('scene 2', live.scene(1)); console.log('slot 11:', vals(11));
  await go('S2 slot 0 param 0 = S1 value', live.param(0, 0, 11));
  await go('scene 1', live.scene(0)); await go('S1 slot 0 param 1 = 5', live.param(0, 1, 5)); await go('scene 2', live.scene(1)); console.log('slot 0:', vals(0));
  console.log('flags at end', Buffer.from(raw.subarray(S5 + 6080, S5 + 6399)).toString('hex'));
  link.dev.editing = false;
  await link.readPatch(home); await wait(500);
  console.log('stored patch unchanged:', same(stored, await link.readPatch(target)));
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally {
  if (link) { link.dev.editing = false; if (home !== undefined) await link.readPatch(home).then(() => console.log('back on', patchLabel(home)), (e) => console.log('not back:', e.message)); link.close(); }
  close();
}
