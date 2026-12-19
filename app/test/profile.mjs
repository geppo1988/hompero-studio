// Device profiles (js/profile.js): the Stage must read as before, an Ampero II (MP-350) patch must be found and decoded,
// and an Ampero II is editable but marked untested. The Ampero II patch here is synthetic, built from AmperoII/RE/KNOWLEDGE_BASE.md:
// no real Ampero II image is available yet.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as S from '../js/stage.js';
import { STAGE, AMPERO2, STOMP, profileOf, sceneLayout, expLayout } from '../js/profile.js';
import { PatchEditor } from '../js/edit.js';
import { LiveEditor, NotLive } from '../js/live.js';
import { undoOn } from '../js/undo.js';
import { DemoLink, BackupLink } from '../js/demo.js';
import { makeBackup, patchFile } from '../js/backup.js';
import { StageLink } from '../js/link.js';
import { settingsFor, SETTINGS } from '../js/settings.js';
import { canWrite } from '../js/globals.js';
import * as g2 from '../js/globals.js';
import { decompress } from '../js/engine/lzo1x.js';
import { readZip, makeZip } from '../js/engine/zip.js';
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
const stb = await makeBackup(stageDemo, { count: 1 });
assert.deepEqual([stb.manifest.device, stb.manifest.model], ['MP-380', 'Ampero II Stage'], 'every backup names its model, the Stage too');

// ---- Ampero II Stomp (MP-300): facts from dtnprt FORMAT.md (captures of a real Stomp V2.5.0)
assert.deepEqual(expLayout(12), { T: 12, pedals: 3, POS: 2, PARAM: 14, MIN: 26, MAX: 74, CURVE: 122, AUTO: 170, TIME: 218, FULL: 266 }, 'Stage section 7 as before');
assert.deepEqual([STOMP.ex.FULL, STOMP.ex.AUTO, STOMP.ex.pedals], [178, 114, 2], 'Stomp section 7: 178 on the device, 114 in a file');
assert.equal(STOMP.sc.SIZE, 3989); assert.deepEqual(STOMP.lengths[3], [8]); assert.deepEqual(STOMP.lengths[8], [39]); assert.deepEqual(STOMP.lengths[9], [45]);
assert.deepEqual([STOMP.label(0), STOMP.label(2), STOMP.label(3), STOMP.label(298), STOMP.label(299)], ['A00-1', 'A00-3', 'A01-1', 'A99-2', 'A99-3']);
assert.equal(STOMP.patches, 300); assert.equal(STOMP.tested, false);
// real Stomp preset files, read from the dtnprt checkout when it is there (never copied into the app)
const DT = at('../../RE/refs/projects/dtnprt_ampero2-com-re/presets/');
let realStomp = 0;
if (existsSync(DT)) for (const f of readdirSync(DT).filter((x) => x.endsWith('.bin'))) {
  const r = decompress(new Uint8Array(readFileSync(DT + f)));
  assert.equal(r.length, 5004, f); assert.equal(profileOf(r), STOMP, f);
  const p = S.decodePatch(r);
  assert.equal(p.scenes.length, 3); assert.equal(p.footswitches.length, 3); assert.equal(p.exp.length, 2); assert.equal(p.exp[0].targets[0].offTime, null, 'a file has no auto-off');
  if (f.startsWith('A75-2-ABCTEST')) { assert.equal(p.name, 'ABCTESTHIJKLMNOP'); assert.deepEqual(p.scenes.map((x) => x.name), ['Narf', 'TEST', 'Blub']); }
  realStomp += 1;
}
const sd = new DemoLink(lib, STOMP), sraw = sd.patches[0];
assert.equal(lens(sraw).get(7), 178); assert.equal(profileOf(sraw), STOMP);
const sp = S.decodePatch(sraw);
assert.deepEqual(sp.scenes.map((x) => x.name), ['Clean', 'Crunch', 'Lead']); assert.deepEqual(sp.footswitches.map((x) => x.code), [27, 28, 29]);
assert.equal(sp.exp.length, 2); assert.deepEqual([sp.exp[1].targets[0].pos, sp.exp[1].targets[0].param], [6, 1]);
assert.deepEqual(S.decodePatch(sd.patches[1]).footswitches.map((x) => [x.code, x.positions]), [[12, [2]], [32, [6, 7]], [13, []]]);
for (const p of sd.patches) assert.equal(profileOf(p), STOMP);
assert.equal(profileOf(sraw.slice()), STOMP);
// edits: expression targets in the 8-target layout, footswitch jobs the Stomp accepts only, undo back to the start
const se = new PatchEditor(sraw);
se.target(1, 2, 3, 0, 10, 90); se.autoOff(1, 2, true); se.sceneName(2, 'Solo'); se.footswitch(0, 'slots'); se.footswitchSlot(0, 4, true);
const sq = S.decodePatch(se.raw);
assert.deepEqual([sq.exp[1].targets[2].pos, sq.exp[1].targets[2].min, sq.exp[1].targets[2].max, sq.exp[1].targets[2].autoOff], [3, 10, 90, true]);
assert.deepEqual(sq.exp[0].targets.map((t) => t.pos), sp.exp[0].targets.map((t) => t.pos), 'EXP 1 untouched');
assert.equal(sq.scenes[2].name, 'Solo'); assert.equal(sq.footswitches[0].code, 12); assert.ok(sq.footswitches[0].positions.includes(4));
for (const c of [30, 31, 34, 15, 38, 22]) assert.throws(() => new PatchEditor(sraw).footswitch(1, c), /does not take/, `job ${c}`);
for (const c of [27, 28, 29, 13, 41, 18, 17, 19, 255, 'slots']) new PatchEditor(sraw).footswitch(2, c);
assert.ok(undoOn(se, sraw, 0)); assert.ok(S.decodePatch(se.raw).exp[1].targets[2].pos > 13, 'undo puts EXP 2 back');
const sl = new LiveEditor(sraw, 0); sl.footswitch(2, 13);
assert.equal(hx(sl.out.get('fs')), '1030001:1b1c0d', 'three footswitch codes, as in the dtnprt capture');
sl.target(1, 0, 4, 1, 0, 100); assert.ok(sl.out.has('et4') && sl.out.has('er4'));
// a whole Stomp patch is accepted for restore only by a Stomp; nothing goes out while the Stomp sits in scene 4/5
link.profile = STOMP; await assert.rejects(link.restorePatch(5, raw), /another firmware or device/, 'no Ampero II patch on a Stomp');
{
  const sent = [], fake = new StageLink({ editing: true, send: async (...m) => { sent.push(m); }, close() {} });
  fake.profile = STOMP; fake.dev.editing = true; let scene = 3; fake.get = async () => Uint8Array.of(scene, 0, 0, 0);
  await assert.rejects(fake.push([['x', [0x01040003, new Uint8Array(8)]]]), /scene 4 or 5/); assert.equal(sent.length, 0, 'nothing sent in scene 4');
  scene = 2; await fake.push([['x', [0x01040003, new Uint8Array(8)]]]); assert.equal(sent.length, 1, 'sent in scene 3');
}
// settings: Stomp ids from dtnprt, one jack, no XLR, no Bluetooth; MIDI IN SOURCE read only
const st3 = settingsFor(STOMP), rows3 = st3.flatMap((g) => g.rows), r3 = (n, g) => rows3.find((s) => s.name === n && (!g || st3.find((x) => x.rows.includes(s)).id === g));
for (const n of ['48V (R)', 'UNBAL. OUTPUT', 'BAL. SOURCE', 'LED STRIP', 'BRIGHTNESS', 'EQ output', 'EXP/CTRL 2 FUNC', 'POWER-ON', 'GROUND LIFT']) assert.ok(!rows3.some((s) => s.name === n), n);
assert.ok(!st3.some((g) => g.id === 'wireless')); assert.ok(rows3.every((s) => !s.sure), 'nothing is confirmed on a Stomp');
assert.deepEqual([r3('OUTPUT LEVEL').at, r3('OUTPUT SOURCE', 'io').at, r3('OUTPUT SOURCE', 'usb').at, r3('FX SND SOURCE', 'usb').at, r3('GLOBAL TEMPO').at, r3('PATCH FS FUNC').at], [13, 14, 8, 6, 5, 7]);
assert.equal(r3('Global tempo value').page, undefined); assert.equal(r3('EXP/CTRL FUNC').options[0][1], 'EXP 1/2');
for (const s of rows3.filter((x) => x.page && typeof x.at === 'number' && x.name !== 'MIDI IN SOURCE')) assert.ok(g2.canWrite(s.page, s.at, 'stomp'), s.name);
assert.ok(!g2.canWrite(6, 0, 'stomp'), 'MIDI IN SOURCE: read only on the Stomp');
assert.equal(hx(g2.settingMessage(1, 13, 1, 'stomp')), '1000e:01'); assert.equal(hx(g2.settingMessage(2, 8, 2, 'stomp')), '20009:02');
assert.equal(hx(g2.settingMessage(7, 7, 53, 'stomp')), '70005:35000000'); assert.equal(hx(g2.settingMessage(7, 3, 18, 'stomp')), '70003:01001200');
assert.equal(hx(g2.settingMessage(7, 5, 1, 'stomp')), '70006:01'); assert.equal(hx(g2.settingMessage(8, 12, 1, 'stomp')), '8000d:01');
for (const f of [() => g2.settingMessage(7, 3, 30, 'stomp'), () => g2.settingMessage(7, 1, 31, 'stomp'), () => g2.settingMessage(1, 9, 1, 'stomp'), () => g2.settingMessage(8, 9, 50, 'stomp'), () => g2.settingMessage(7, 7, 50, 'stomp'), () => g2.settingMessage(2, 5, 1, 'stomp')]) assert.throws(f);
assert.ok(g2.isSettingMessage(0x0001000e, Uint8Array.of(1), 'stomp') && !g2.isSettingMessage(0x0001000a, Uint8Array.of(1), 'stomp'));
assert.equal(g2.settingChanges({ 3: new Uint8Array(148) }, { 3: (() => { const b = new Uint8Array(148); new DataView(b.buffer).setFloat32(144, 1, true); return b; })() }, 'stomp').eq.output, undefined, 'EQ output never written on a Stomp');
assert.deepEqual(g2.pagesOf('stomp'), [1, 2, 3, 6, 7, 8, 9, 10]);
assert.match(st3.find((g) => g.id === 'system').rows.find((s) => s.name === 'Reset patches').about, /A00-1 to A32-3/);
// backup of the Stomp demo: its labels, its model, no page 0, and it opens again as a Stomp
const sb = await makeBackup(sd, { count: 4 });
assert.deepEqual(sb.manifest.patches.map((x) => x.label), ['A00-1', 'A00-2', 'A00-3', 'A01-1']);
assert.equal(sb.manifest.device, 'MP-300'); assert.match(sb.fileName, /^AmperoStomp_Backup_/);
const sz = await readZip(new Uint8Array(await sb.blob.arrayBuffer()));
assert.ok(!sz.has('global/page_00.bin') && sz.has('global/page_07.bin'));
assert.equal((await BackupLink.open(lib, new Uint8Array(await sb.blob.arrayBuffer()))).profile, STOMP);
// ---- backups of one model never go to another
{
  // one patch alone: model, label and name in the file name; the same .prst bytes as in a backup
  const one = patchFile(await sd.readPatch(1), 1, STOMP);
  assert.match(one.fileName, /^AmperoStomp_A00-2_.+\.prst$/);
  assert.deepEqual(decodePrst(one.data), await sd.readPatch(1)); assert.equal(profileOf(decodePrst(one.data)), STOMP);
  assert.match(patchFile(await stageDemo.readPatch(0), 0, STAGE).fileName, /^AmperoStage_A01-1_/);

  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  const sbl = await BackupLink.open(lib, await bytes(sb.blob));
  assert.match(sbl.title, /^Backup Ampero II Stomp /);
  sbl.checkFor(STOMP);
  assert.throws(() => sbl.checkFor(STAGE), /from an Ampero II Stomp, the pedal is an Ampero II Stage\. Nothing was written/);
  assert.throws(() => sbl.checkFor(AMPERO2), /the pedal is an Ampero II\b/);
  // rewrite a manifest: same patches, another model or none
  const remake = async (src, edit) => { const z = await readZip(await bytes(src.blob)), m = JSON.parse(new TextDecoder().decode(z.get('manifest.json'))); edit(m);
    return bytes(makeZip([...z].map(([name, data]) => ({ name, data: name === 'manifest.json' ? JSON.stringify(m) : data })))); };
  // a backup made before 0.1.6 has no model when it is a Stage: it opens as a Stage
  const old = await BackupLink.open(lib, await remake(stb, (m) => { delete m.device; delete m.model; }));
  assert.equal(old.profile, STAGE); old.checkFor(STAGE); assert.throws(() => old.checkFor(STOMP), /Nothing was written/);
  // Stomp patches in a file that says Stage: refused whole
  await assert.rejects(BackupLink.open(lib, await remake(sb, (m) => { m.device = 'MP-380'; })), /says Ampero II Stage, but it holds patches of another model/);
  await assert.rejects(BackupLink.open(lib, await remake(sb, (m) => { m.device = 'MP-999'; })), /model the app does not know \(MP-999\)/);
  await assert.rejects(BackupLink.open(lib, await remake(sb, (m) => { m.format = 'x'; })), /not a Hompero Studio backup/);
}

console.log(`profiles ok (Stage unchanged, synthetic Ampero II: detect, decode, edit, undo, editable but untested, settings, backup; Stomp: ${realStomp} real dtnprt files, demo, edit, undo, live, scene 4/5 guard, settings, backup)`);
