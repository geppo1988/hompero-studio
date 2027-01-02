// sameSound: is there anything to lose after Undo? node app/test/unsaved.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLibrary, getLibrary } from '../js/library.js';
import { DemoLink } from '../js/demo.js';
import { LiveEditor } from '../js/live.js';
import { undoOn, sameSound } from '../js/undo.js';
setLibrary(JSON.parse(readFileSync(new URL('../data/library.json', import.meta.url))));
const raw = new DemoLink(getLibrary()).patches[1];
assert.ok(sameSound(raw, raw.slice()));
for (const [scene, change] of [[0, (e) => e.volume([0], 33)], [1, (e) => e.volume([1], 33)], [2, (e) => e.param([2], 2, 0, 77)], [1, (e) => e.power([1], 2, false)], [0, (e) => e.quick(0, 2, 0)], [0, (e) => e.tempo([0], 90)]]) {
  const e = new LiveEditor(raw, scene); change(e); assert.ok(!sameSound(e.raw, raw), `scene ${scene + 1}: a change counts`);
  const back = new LiveEditor(e.raw, scene); assert.ok(undoOn(back, raw, scene)); assert.ok(sameSound(back.raw, raw), `scene ${scene + 1}: undone, nothing to lose`);
}
console.log('unsaved: ok');
