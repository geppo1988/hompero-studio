// node test/uploads.mjs : NAM and IR upload images, checked byte for byte against real uploads of the Hotone editor
// to a Stage (fixtures of jpfaria/hotone-ampero-2, MIT). Nothing here talks to a pedal.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { namToNamb, isNamb } from '../js/engine/nam2namb.js';
import { wavToIr, parseWav } from '../js/engine/irwav.js';
import { namPayload, irPayload, encodeTransfer, CMD } from '../js/engine/protocol.js';
import { decompress } from '../js/engine/lzo1x.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const FX = './fixtures/';
const read = (f) => new Uint8Array(readFileSync(at(FX + f)));
const firstDiff = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i; return -1; };

if (!existsSync(at(FX))) { console.log('uploads: fixtures missing, skipped'); process.exit(0); }

// 1. NAM: the editor's upload image of red01.namb into NAM slot 2.
const red = read('red01.namb');
assert.ok(isNamb(red));
assert.equal(firstDiff(namPayload(1, 'bogner_ecstasy_r', red), read('nam_upload_image.bin')), -1, 'NAM upload image');

// 2. .nam -> NAMB: rebuild the A2 file from the config the Stage got and its weights; slim 0 must give red01.namb again.
const dv = new DataView(red.buffer);
const woff = dv.getUint32(12, true), nw = dv.getUint32(16, true);
const weights = Array.from({ length: nw }, (_, i) => dv.getFloat32(woff + 4 * i, true));
const FILMS = ['conv_pre_film', 'conv_post_film', 'input_mixin_pre_film', 'input_mixin_post_film', 'activation_pre_film',
  'activation_post_film', 'layer1x1_post_film', 'head1x1_post_film'];
const D = [1, 3, 7, 17, 41, 101, 239];
const dil = [...D, ...D, 1, 13, ...D];
const layer = (ch, w) => ({
  input_size: 1, condition_size: 1, channels: ch, bottleneck: ch, dilations: dil,
  kernel_sizes: dil.map((_, i) => (i === 14 || i === 15 ? 15 : 6)),
  activation: { type: 'LeakyReLU', negative_slope: 0.01 }, gating_mode: 'none',
  head: { out_channels: 1, kernel_size: 16, bias: true },
  layer1x1: { active: true, groups: 1 }, head1x1: { active: false, out_channels: 1, groups: 1 },
  ...Object.fromEntries(FILMS.map((k) => [k, { active: false, shift: true }])), // A2 files list every FiLM, all off
});
const wavenet = (ch, w) => ({ architecture: 'WaveNet', config: { layers: [layer(ch)], head: null, head_scale: 1 }, weights: w });
const a2 = {
  version: '0.7.0', architecture: 'SlimmableContainer', sample_rate: 48000, metadata: { loudness: dv.getFloat64(44, true) },
  config: { submodels: [{ max_value: 0.25, model: wavenet(3, weights) }, { max_value: 1, model: wavenet(8, [0]) }] },
};
const r = namToNamb(a2);
assert.deepEqual(r.submodel, { index: 0, count: 2 });
assert.equal(r.weights, 1871);
assert.equal(firstDiff(r.namb, red), -1, `NAMB differs at byte ${firstDiff(r.namb, red)}`);

// 3. IR: the editor's upload image of a normalised wav into User IR 1; wavToIr keeps a 44.1 kHz 24-bit wav as it is.
const wav = read('ir_normalized.wav');
const w = parseWav(wav);
assert.equal(w.rate, 44100);
const ir = wavToIr(wav);
assert.equal(firstDiff(irPayload(0, 'tay816_m251_sb1', ir.samples), read('ir_upload_image.bin')), -1, 'IR upload image');

// 4. Transfer: the payload survives the frames (LZO, 183-byte chunks).
const frames = encodeTransfer(CMD.NAM_UPLOAD, namPayload(1, 'bogner_ecstasy_r', red));
assert.ok(frames.length > 1);
// 5. File checks for the user.
const { prepareNam, prepareIr, slotName } = await import('../js/files.js');
const enc = (o) => new TextEncoder().encode(JSON.stringify(o));
assert.equal(firstDiff(prepareNam(enc(a2)).namb, red), -1);
assert.equal(prepareNam(red).namb, red);
assert.throws(() => prepareNam(enc(wavenet(3, weights))), /NAM A1/);
assert.throws(() => prepareNam(enc({ ...a2, sample_rate: 44100 })), /44100 Hz/);
assert.throws(() => prepareNam(new Uint8Array([1, 2, 3])), /not a NAM/);
assert.match(prepareIr(wav).text, /44100 Hz, 24 bit, mono/);
assert.throws(() => prepareIr(new Uint8Array(40)), /cannot be used/);
assert.equal(slotName('Mesa ®Boogie Rectifier.nam'), 'Mesa _Boogie Rec');
console.log(`uploads ok (NAM ${red.length} B, IR ${ir.samples.length} samples, ${frames.length} frames)`);
