// Several patch files at once (js/install.js): which places they get, zip files, refused files, places that changed meanwhile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setLibrary } from '../js/library.js';
import { decodePatch } from '../js/stage.js';
import { DemoLink } from '../js/demo.js';
import { STAGE } from '../js/profile.js';
import { encodePrst } from '../js/engine/prst.js';
import { makeZip } from '../js/engine/zip.js';
import { partialBackup } from '../js/backup.js';
import { placesFor, rangeOf, freeRuns, checkPlaces, readPatchFiles } from '../js/install.js';

const lib = JSON.parse(readFileSync(fileURLToPath(new URL('../data/library.json', import.meta.url)), 'utf8')); setLibrary(lib);
const isEmptyName = (n) => !n || n === 'Empty', names = ['A', 'Empty', 'B', '', 'Empty', 'C'];
assert.deepEqual(rangeOf(0, 5, { names, isEmptyName }), [1, 3, 4], 'a range takes only empty places');
assert.deepEqual(rangeOf(4, 2, { names, isEmptyName }), [3, 4], 'in either direction');
assert.deepEqual(rangeOf(1, 3, { names, isEmptyName, onlyEmpty: false }), [1, 2, 3], 'unless the user wants all of it');
assert.deepEqual(placesFor(3, new Set([4, 1, 3])), [1, 3, 4], 'top to bottom, whatever the order of the clicks');
assert.deepEqual(placesFor(2, new Set([4, 1, 3])), [1, 3], 'no more places than patches');
assert.deepEqual(freeRuns(names, isEmptyName), [{ start: 1, end: 1, size: 1 }, { start: 3, end: 4, size: 2 }]);

const d = new DemoLink(lib), raw = d.patches[0], name = decodePatch(raw).name, opts = { label: (i) => STAGE.label(i), isEmptyName };
checkPlaces(new Map([[0, raw], [9, d.empty]]), { 0: name, 9: 'Empty' }, opts);
assert.throws(() => checkPlaces(new Map([[9, raw]]), { 9: 'Empty' }, opts), /A02-5 holds something else.*nothing was written/);
assert.throws(() => checkPlaces(new Map([[0, raw]]), { 0: 'Other' }, opts), /nothing was written/);

const file = (n, data) => ({ name: n, arrayBuffer: async () => { const b = data instanceof Uint8Array ? data : new TextEncoder().encode(data); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
const blob = async (b) => new Uint8Array(await b.arrayBuffer()), p = (i) => encodePrst(d.patches[i]);
const zip = await blob(makeZip([{ name: 'x/b10.prst', data: p(1) }, { name: 'x/b9.prst', data: p(2) }, { name: 'note.txt', data: 'hi' }, { name: '__MACOSX/x/._b9.prst', data: 'junk' }]));
const r = await readPatchFiles([file('z.zip', zip), file('a.prst', p(0)), file('bad.prst', 'nothing')], STAGE);
assert.deepEqual(r.items.map((x) => x.file), ['a.prst', 'b9.prst', 'b10.prst']);
assert.ok(r.items.every((x) => x.raw.length === 7701));
assert.equal(r.refused.length, 1); assert.match(r.refused[0], /^bad\.prst/);
const backup = await blob(partialBackup([{ index: 0, raw }]).blob);
assert.match((await readPatchFiles([file('b.zip', backup)], STAGE)).refused[0], /Restore from a backup/);
console.log('install: all checks passed');
