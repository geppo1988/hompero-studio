// Rename a stored patch: only the name changes. node app/test/rename.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLibrary, getLibrary } from '../js/library.js';
import { DemoLink } from '../js/demo.js';
import { PROFILES } from '../js/profile.js';
import { decodePatch } from '../js/stage.js';
import { renamed } from '../js/rename.js';
setLibrary(JSON.parse(readFileSync(new URL('../data/library.json', import.meta.url))));
for (const pr of PROFILES) for (const raw of new DemoLink(getLibrary(), pr).patches) {
  const was = decodePatch(raw).name, r = renamed(raw, 'Été long name of 20');
  assert.equal(decodePatch(r).name, 't long name of 20'.slice(0, 16)); assert.equal(r.length, raw.length);
  assert.deepEqual(renamed(r, was), raw, `${pr.name}, ${was}: everything else is as before`);
}
console.log('rename: ok');
