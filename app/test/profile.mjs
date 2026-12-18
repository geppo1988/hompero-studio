// Device profiles (js/profile.js): the Stage must read as before, an Ampero II (MP-350) patch must be found and decoded,
// and an Ampero II is editable but marked untested. The Ampero II patch here is synthetic, built from AmperoII/RE/KNOWLEDGE_BASE.md:
// no real Ampero II image is available yet.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as S from '../js/stage.js';
import { STAGE, AMPERO2, profileOf, sceneLayout } from '../js/profile.js';
import { PatchEditor } from '../js/edit.js';
import { LiveEditor, NotLive } from '../js/live.js';
import { undoOn } from '../js/undo.js';
import { DemoLink, BackupLink } from '../js/demo.js';
import { makeBackup } from '../js/backup.js';
import { StageLink } from '../js/link.js';
import { settingsFor, SETTINGS } from '../js/settings.js';
import { canWrite } from '../js/globals.js';
import * as g2 from '../js/globals.js';
import { decompress } from '../js/engine/lzo1x.js';
import { readZip } from '../js/engine/zip.js';
import { decodePrst } from '../js/engine/prst.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const lib = JSON.parse(readFileSync(at('../data/library.json'), 'utf8'));
const lens = (raw) => { const m = new Map(), d = new DataView(raw.buffer, raw.byteOffset); for (let o = 0; o < raw.length;) { const t = d.getUint32(o, true), n = d.getUint32(o + 4, true); m.set(t, n); o += 8 + n; } return m; };

// ---- the scene table: one formula, the Stage numbers we measured and the Ampero II numbers of the KB
assert.deepEqual(Object.values(sceneLayout(5)), [6000, 6060, 6070, 6080, 6085, 6086, 6087, 6099, 6399, 6439]);
assert.deepEqual(Object.values(sceneLayout(4)), [4800, 4848, 4856, 4864, 4868, 4869, 4870, 4882, 5182, 5214]);
assert.deepEqual(S.FLAGS, { TOUCHED: 6080, VOLUME: 6085, TEMPO: 6086, POWER: 6087, PARAM: 6099 });
assert.equal(S.patchLabel(299), 'A60-5'); assert.equal(S.patchLabel(5), 'A02-1');
assert.equal(AMPERO2.label(299), 'A75-4'); assert.equal(AMPERO2.label(4), 'A02-1'); assert.equal(AMPERO2.label(123), 'A31-4');
assert.equal(STAGE.patches, 300); assert.equal(AMPERO2.patches, 300);

// ---- the Stage: real images and the demo are Stage
const FX = at('./fixtures/');
if (existsSync(FX)) for (const f of readdirSync(FX).filter((x) => x.startsWith('patch_') && x.endsWith('.bin'))) {
  const b = new Uint8Array(readFileSync(FX + f)), raw = (b.length === 7705 ? b : decompress(b)).slice(4);
  assert.equal(profileOf(raw), STAGE, f); assert.equal(S.decodePatch(raw).profile, STAGE);
  assert.ok(!Object.keys(S.decodePatch(raw)).includes('profile'), 'the profile is not part of the data');
}
const stageDemo = new DemoLink(lib);
for (const p of stageDemo.patches) assert.equal(profileOf(p), STAGE);

// ---- a synthetic Ampero II patch
const demo = new DemoLink(lib, AMPERO2), raw = demo.patches[0];
assert.equal(raw.length, 6406, 'patch image without the u32 index');
assert.deepEqual([...lens(raw)], [[0, 10], [1, 101], [2, 6], [3, 11], [4, 72], [5, 5214], [6, 540], [7, 266], [8, 52], [9, 54]]);
assert.deepEqual([...raw.subarray(8, 18)], [4, 3, 12, 3, 4, 4, 2, 1, 3, 6], 'section 0 says Ampero II');
assert.equal(profileOf(raw), AMPERO2);
S.sections(raw); // accepted
const p = S.decodePatch(raw);
assert.equal(p.profile, AMPERO2);
assert.equal(p.name, 'Twin Split');
assert.deepEqual(p.scenes.map((s) => s.name), ['Clean', 'Crunch', 'Lead', 'Solo']);
assert.deepEqual(p.scenes.map((s) => s.volume), [60, 58, 66, 70]);
assert.equal(p.footswitches.length, 4);
assert.deepEqual(p.footswitches.map((f) => f.code), [27, 28, 33, 34]);
assert.deepEqual(p.footswitches[3].positions, [8, 9]);
assert.equal(p.blocks[0].on.length, 4);
assert.equal(p.blocks[2].on[0], false, 'scene 1 has the drive off');
assert.deepEqual(S.decodePatch(demo.patches[2]).patchMidi, [{ ch: 0, cmd: 128, data: 5 }]);
assert.equal(S.decodePatch(demo.patches[2]).footswitches[0].midi.length, 0);
assert.equal(S.decodePatch(demo.empty).name, 'Empty');
assert.deepEqual(await demo.patchNames().then((n) => [n.length, n[0], n[3]]), [300, 'Twin Split', 'Empty']);

// a Stage section next to an Ampero II section 0 is refused, and so is a patch of neither
const mixed = raw.slice(); mixed.set(STAGE.descriptor, 8);
assert.equal(profileOf(mixed), null); assert.throws(() => S.sections(mixed), /not an Ampero II Stage/);
assert.throws(() => S.decodePatch(new Uint8Array(40)), /not an Ampero II Stage/);

// ---- editing in memory (demo): every change lands in the Ampero II layout and can be undone
const L = AMPERO2.sc, e = new PatchEditor(raw);
assert.equal(e.profile, AMPERO2);
e.volume([3], 80); e.tempo([2], 140); e.sceneName(3, 'Lead 2'); e.power([1], 0, false); e.param([3], 3, 0, 33);
e.footswitchSlot(0, 5, true); e.swap(0, 1);
const q = S.decodePatch(e.raw);
assert.equal(q.scenes[3].volume, 80); assert.equal(q.scenes[2].tempo, 140); assert.equal(q.scenes[3].name, 'Lead 2');
assert.equal(q.blocks[1].on[1], false, 'the gate moved to position 1 and is off in scene 2');
assert.ok(q.footswitches[0].positions.includes(5));
assert.equal(e.raw.length, raw.length);
assert.equal(new DataView(e.sc.b.buffer, e.sc.b.byteOffset).getUint16(L.VOL + 6, true), 80);
assert.equal(e.sc.b[L.F_VOLUME] & 8, 0, 'scene 4 has its own volume');
assert.ok(e.raw.subarray(0, 18).every((v, i) => v === raw[i]), 'section 0 untouched');
// nothing outside the Ampero II sections moved: the bytes after section 9 do not exist, sizes stay
assert.deepEqual([...lens(e.raw)], [...lens(raw)]);
// undo gives the same answers as on the same change to a Stage patch (scene 4 = the last Ampero II scene)
const STEPS = [(x) => x.volume([3], 80), (x) => x.tempo([2], 140), (x) => x.sceneName(3, 'Lead 2'), (x) => x.power([1], 0, false), (x) => x.param([3], 3, 0, 33), (x) => x.footswitchSlot(0, 5, true), (x) => x.swap(0, 1)];
const undoes = (from) => STEPS.map((f) => { const x = new PatchEditor(from); f(x); return [0, 1, 2, 3].map((n) => undoOn(new PatchEditor(x.raw), from, n)); });
assert.deepEqual(undoes(raw), undoes(stageDemo.patches[0]));
{ const x = new PatchEditor(raw); STEPS.filter((_, k) => k !== 5).forEach((f) => f(x)); assert.ok(undoOn(x, raw, 3)); const r = S.decodePatch(x.raw); assert.equal(r.scenes[3].name, 'Solo'); assert.equal(r.scenes[3].volume, 70); assert.equal(r.blocks[0].slot, 0, 'the swap is undone'); }
assert.equal(undoOn(new PatchEditor(e.raw), stageDemo.patches[0], 0), false, 'a Stage patch is never an undo of an Ampero II patch');
e.remove(9); assert.ok(!S.decodePatch(e.raw).footswitches[3].positions.includes(9));

// ---- on the pedal: the Ampero II is editable (owner 2026-12-18) but flagged untested; the app asks before editing
new LiveEditor(raw, 0); new LiveEditor(stageDemo.patches[0], 0);
assert.equal(AMPERO2.tested, false); assert.equal(STAGE.tested, true);
const link = new StageLink({ editing: false, close() {} });
link.editing = true; assert.equal(link.editing, true, 'Stage: editing as before');
link.profile = AMPERO2; link.editing = true; assert.equal(link.editing, true, 'Ampero II: editing on');
link.editing = false; assert.equal(link.dev.editing, false, 'read only when the user says so');
link.profile = STAGE; await assert.rejects(link.restorePatch(5, raw), /another firmware or device/, 'an Ampero II patch never goes to a Stage');

// ---- settings: no Bluetooth, LED strip or second jack; nothing confirmed; Stage list unchanged
const a2 = settingsFor(AMPERO2), names = a2.flatMap((g) => g.rows.map((s) => s.name));
assert.equal(settingsFor(STAGE), SETTINGS); assert.equal(settingsFor(null), SETTINGS);
assert.ok(!a2.some((g) => g.id === 'wireless'));
for (const n of ['LED STRIP', 'EXP/CTRL 2 FUNC', 'INPUT CH (BT)', 'Bluetooth AUDIO']) assert.ok(!names.includes(n), n);
for (const n of ['GROUND LIFT', 'EXP/CTRL FUNC', 'INPUT CH (DIN)', '48V (R)']) assert.ok(names.includes(n), n);
assert.ok(a2.every((g) => g.rows.every((s) => !s.sure)), 'nothing is confirmed on an Ampero II');
// Every Ampero II row with a page can be written with the Ampero II ids; one jack: EXT FS bytes 1-3, PATCH FS FUNC 7, tempo 8.
for (const s of a2.flatMap((g) => g.rows).filter((x) => x.page && typeof x.at === 'number')) assert.ok(g2.canWrite(s.page, s.at, 'ampero2'), s.name);
const row = (n) => a2.flatMap((g) => g.rows).find((s) => s.name === n);
assert.deepEqual([row('EXT FS1 (single)').at, row('EXT FS1 (dual)').at, row('EXT FS2 (dual)').at, row('PATCH FS FUNC').at, row('GLOBAL TEMPO').at, row('GROUND LIFT').at], [1, 2, 3, 7, 8, 4]);
const hx = ([c, p]) => `${c.toString(16)}:${Buffer.from(p).toString('hex')}`;
assert.equal(hx(g2.settingMessage(7, 7, 52, 'ampero2')), '70005:34000000'); assert.equal(hx(g2.settingMessage(7, 3, 19, 'ampero2')), '70003:01001300');
assert.equal(hx(g2.settingMessage(1, 4, 1, 'ampero2')), '10005:01'); assert.ok(g2.isSettingMessage(0x00070005, Uint8Array.of(52, 0, 0, 0), 'ampero2'));
for (const f of [() => g2.settingMessage(6, 0, 1, 'ampero2'), () => g2.settingMessage(6, 8, 1, 'ampero2'), () => g2.settingMessage(8, 10, 1, 'ampero2'), () => g2.settingMessage(7, 7, 50, 'ampero2'), () => g2.settingMessage(7, 3, 31, 'ampero2'), () => g2.settingMessage(1, 4, 1)]) assert.throws(f);
assert.ok(!g2.isSettingMessage(0x00070005, Uint8Array.of(52, 0, 0, 0)), 'PATCH FS FUNC is not a Stage id');
assert.match(a2.find((g) => g.id === 'system').rows.find((s) => s.name === 'Reset patches').about, /A01-1 to A31-4/);
assert.ok(SETTINGS.some((g) => g.id === 'wireless') && canWrite(1, 15), 'the Stage keeps its settings');

// ---- backup of the Ampero II demo: its labels, its model, and it opens again as an Ampero II
const bk = await makeBackup(demo, { count: 5 });
assert.deepEqual(bk.manifest.patches.map((x) => x.label), ['A01-1', 'A01-2', 'A01-3', 'A01-4', 'A02-1']);
assert.equal(bk.manifest.device, 'MP-350'); assert.match(bk.fileName, /^AmperoII_Backup_/);
const zip = await readZip(new Uint8Array(await bk.blob.arrayBuffer()));
assert.deepEqual(decodePrst(zip.get(bk.manifest.patches[0].file)), raw);
const bkl = await BackupLink.open(lib, new Uint8Array(await bk.blob.arrayBuffer()));
assert.equal(bkl.profile, AMPERO2);
assert.equal(((await makeBackup(stageDemo, { count: 1 })).manifest.device), undefined, 'the Stage manifest is as before');

console.log('profiles ok (Stage unchanged, synthetic Ampero II: detect, decode, edit, undo, editable but untested, settings, backup)');
