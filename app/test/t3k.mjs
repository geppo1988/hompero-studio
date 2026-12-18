// node test/t3k.mjs : TONE3000 pieces that run without the network (PKCE, callback, model filter, names, mock files).
import assert from 'node:assert/strict';
import * as T from '../js/t3k.js';
import { prepareNam, prepareIr } from '../js/files.js';

assert.equal(await T.challenge('dBjftJeZ4CVP-mJ92ZXTN6vT-1pLGnGfH6kMmc5Y7gx'), '22isV3wtGLq7-be7sA3jR5R8aJL3BkEpOZbGwgXtaVw', 'S256, value from Python hashlib');
assert.match(T.randomString(64), /^[A-Za-z0-9._~-]{64}$/);
assert.deepEqual(T.parseCallback('code=abc&state=s1&tone_id=42', 's1'), { code: 'abc', toneId: 42, canceled: false });
assert.throws(() => T.parseCallback('code=abc&state=other', 's1'), /does not belong/);
assert.throws(() => T.parseCallback('code=abc&state=s1', null), /does not belong/);
assert.equal(T.parseCallback('canceled=true&state=s1', 's1').canceled, true);
assert.throws(() => T.parseCallback('error=server_error&state=s1', 's1'), /server_error/);
const nam = { format: 'nam' }, ir = { format: 'ir' };
const ms = [{ id: 1, model_url: 'u1', architecture_version: '1' }, { id: 2, model_url: 'u2', architecture_version: '2' }, { id: 3, model_url: '', architecture_version: '2' }, { id: 4, model_url: 'u4' }];
assert.deepEqual(T.usableModels(nam, ms, 'nam').map((m) => m.id), [2, 4]);
assert.deepEqual(T.usableModels(ir, ms, 'ir').map((m) => m.id), [4]);
assert.deepEqual(T.usableModels(ir, ms, 'nam'), [], 'an IR tone for a NAM slot');
assert.equal(T.slotNameOf({ id: 7, title: 'Tone' }, { name: 'Mesa Mark IIC+ Lead.nam' }), 'Mesa Mark IIC+ L');
assert.equal(T.slotNameOf({ id: 7, title: 'Ünïcode' }, { name: '' }), 'ncode');
assert.equal(T.slotNameOf({ id: 7, title: '' }, { name: '' }), 'TONE3000 7');
assert.match(prepareNam(T.mockNam()).text, /NAM A2, part 1 of 2/);
assert.match(prepareIr(T.mockWav()).text, /48000 Hz, 16 bit, mono/);
const note = T.noteFor({ tone: { id: 5, title: 'T', license: 'cc-by-nc', user: { username: 'u' } }, model: { name: 'M' } }, 'x');
assert.deepEqual([note.by, note.licence, note.url], ['u', 'CC BY-NC 4.0', 'https://www.tone3000.com/tones/5']);
console.log('t3k ok');
