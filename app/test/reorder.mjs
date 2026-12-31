// Reorder patches and banks (js/reorder.js) on the demo, partial backups (js/backup.js), demo restorePatch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setLibrary } from '../js/library.js';
import { decodePatch } from '../js/stage.js';
import { DemoLink, BackupLink } from '../js/demo.js';
import { STAGE, STOMP, AMPERO2 } from '../js/profile.js';
import { ReorderPlan, applyPlan, putBack } from '../js/reorder.js';
import { partialBackup } from '../js/backup.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const lib = JSON.parse(readFileSync(at('../data/library.json'), 'utf8')); setLibrary(lib);
let n = 0; const ok = (name, fn) => Promise.resolve(fn()).then(() => { n++; }, (e) => { console.error('FAIL', name); throw e; });

// plan
await ok('swap, move, banks, undo', () => {
  const p = new ReorderPlan(15, 5);
  assert.ok(p.swap(0, 3)); assert.deepEqual(p.changes(), [{ to: 0, from: 3 }, { to: 3, from: 0 }]);
  assert.ok(!p.swap(2, 2)); assert.ok(!p.swap(0, 15)); assert.ok(!p.swap(-1, 2));
  assert.ok(p.undo()); assert.deepEqual(p.changes(), []); assert.ok(!p.undo());
  p.move(0, 3); assert.deepEqual(p.at.slice(0, 5), [1, 2, 3, 0, 4]); assert.equal(p.changes().length, 4);
  p.move(3, 0); assert.deepEqual(p.changes(), []);
  p.swapBanks(0, 2); assert.deepEqual(p.at, [10, 11, 12, 13, 14, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4]); assert.equal(p.changes().length, 10);
  assert.ok(!p.swapBanks(1, 3)); assert.ok(p.moved(0) && !p.moved(5));
  p.swap(10, 11); assert.equal(p.at[10], 1); p.undo(); p.undo(); assert.deepEqual(p.changes(), []);
});

await ok('move several', () => {
  const p = new ReorderPlan(10, 5);
  assert.ok(p.moveMany([0, 1, 2], 10)); assert.deepEqual(p.at, [3, 4, 5, 6, 7, 8, 9, 0, 1, 2]); // the first ones to the very end
  assert.ok(p.undo()); assert.deepEqual(p.changes(), []); // one step
  assert.ok(p.moveMany([7, 1, 4], 3)); assert.deepEqual(p.at, [0, 2, 1, 4, 7, 3, 5, 6, 8, 9]); p.undo(); // scattered: list order, together
  assert.ok(p.moveMany([8, 9], 0)); assert.deepEqual(p.at, [8, 9, 0, 1, 2, 3, 4, 5, 6, 7]); p.undo();
  for (const [a, b] of [[[], 5], [[0], 0], [[0, 1], 1], [[8, 9], 10], [[10], 0], [[0], 11], [[0], -1], [[0.5], 3]]) assert.ok(!p.moveMany(a, b), JSON.stringify([a, b]));
  assert.equal(p.history.length, 0);
  for (let t = 0; t < 500; t++) { // nothing lost, nothing twice
    const q = new ReorderPlan(300, 5), pick = q.at.filter(() => Math.random() < 0.3); q.moveMany(pick, Math.floor(Math.random() * 301));
    assert.deepEqual([...q.at].sort((a, b) => a - b), Array.from({ length: 300 }, (_v, i) => i));
  }
});

// applying on the demo of every model: names and patches end where the plan says, putBack restores all
for (const pr of [STAGE, AMPERO2, STOMP]) {
  await ok(`apply ${pr.id}`, async () => {
    const d = new DemoLink(lib, pr), names0 = await d.patchNames(), raw0 = await Promise.all(names0.map((_v, i) => d.readPatch(i)));
    const plan = new ReorderPlan(pr.patches, pr.perBank);
    plan.moveMany([0, 1, 2], pr.patches); plan.swap(0, 2); plan.swapBanks(0, 1); plan.move(pr.perBank, pr.perBank * 2); // a patch into an empty bank
    const ch = plan.changes(), seen = [];
    const io = { read: (i) => d.readPatch(i), write: (i, raw) => d.restorePatch(i, raw, 0), progress: (...a) => seen.push(a[0]) };
    const r = await applyPlan(ch, io);
    assert.equal(r.error, null); assert.equal(r.written.length, ch.length);
    assert.ok(seen.includes('read') && seen.includes('write'));
    const names = await d.patchNames();
    plan.at.forEach((from, to) => assert.equal(names[to], names0[from], `${pr.id} place ${to}`));
    for (const { to, from } of ch) assert.equal(await d.readPatch(to), raw0[from]);
    assert.equal(await putBack(r, io), ch.length);
    assert.deepEqual(await d.patchNames(), names0);
  });
}

await ok('stop and error keep what was written', async () => {
  const d = new DemoLink(lib, STAGE), plan = new ReorderPlan(300, 5); plan.swapBanks(0, 3);
  const ac = new AbortController(); let w = 0;
  const r = await applyPlan(plan.changes(), { read: (i) => d.readPatch(i), write: async (i, raw) => { await d.restorePatch(i, raw, 0); if (++w === 4) ac.abort(); }, signal: ac.signal });
  assert.equal(r.error.message, 'stopped'); assert.equal(r.written.length, 4);
  await putBack(r, { write: (i, raw) => d.restorePatch(i, raw, 0) });
  assert.equal((await d.patchNames())[0], 'Twin Split');
  const bad = await applyPlan(plan.changes(), { read: (i) => d.readPatch(i), write: async (i) => { if (i === 2) throw new Error('the pedal holds something else'); } });
  assert.match(bad.error.message, /something else/); assert.deepEqual(bad.written, [0, 1]);
});

await ok('demo restorePatch refuses another model and a backup', async () => {
  const st = new DemoLink(lib, STAGE), so = new DemoLink(lib, STOMP);
  await assert.rejects(st.restorePatch(0, await so.readPatch(0), 0), /another firmware or device/);
  await assert.rejects(st.restorePatch(300, await st.readPatch(0), 0), /unexpected patch number/);
});

await ok('partial backup opens and lists only its patches', async () => {
  for (const pr of [STAGE, STOMP]) {
    const d = new DemoLink(lib, pr), items = [{ index: 7, raw: await d.readPatch(1) }, { index: 0, raw: await d.readPatch(0) }];
    const { blob, fileName, manifest } = partialBackup(items, { profile: pr, firmware: 'Demo' });
    assert.match(fileName, new RegExp(`^${pr.id === 'stage' ? 'AmperoStage' : 'AmperoStomp'}_Before_reorder_2_patches_`));
    assert.deepEqual(manifest.patches.map((p) => p.index), [0, 7]); assert.equal(manifest.device, pr.code);
    const b = await BackupLink.open(lib, new Uint8Array(await blob.arrayBuffer()));
    assert.equal(b.profile, pr); b.checkFor(pr);
    assert.equal(decodePatch(b.patches[7]).name, decodePatch(items[0].raw).name);
    await assert.rejects(b.restorePatch(0, items[1].raw, 0), /reading only/);
  }
});

console.log(`reorder: ${n} checks passed`);
