// NAM models and IRs for the pedal's slots: checks the file and turns it into what the pedal takes. Nothing is sent here.
// The Stage runs NAM A2 models (their smallest part, float weights, like Hotone's own software) and user IRs of
// 2048 samples at 44.1 kHz, 24 bit. Larger NAM parts or A1 models were never tried on the pedal: refused for now.
import { namToNamb, isNamb } from './engine/nam2namb.js';
import { wavToIr } from './engine/irwav.js';

export const NAME_MAX = 16;
export const NAM_SLOTS = 30, IR_SLOTS = 50;

/** File name without extension, plain ASCII, at most NAME_MAX characters. */
export const slotName = (file) => file.replace(/\.[^.]*$/, '').replace(/[^\x20-\x7e]/g, '_').slice(0, NAME_MAX);

/** .nam (JSON) or .namb bytes -> { namb, text } or throws an Error with a message for the user. */
export function prepareNam(bytes) {
  if (isNamb(bytes)) return { namb: bytes, text: `NAMB file, ${bytes.length} bytes` };
  let model;
  try { model = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('This is not a NAM file.'); }
  if (!model || typeof model !== 'object' || !model.architecture) throw new Error('This is not a NAM file.');
  if (model.architecture !== 'SlimmableContainer') {
    throw new Error(`This is a NAM A1 model (${model.architecture}). The pedal plays NAM A2 models: on TONE3000 pick a tone with "A2".`);
  }
  if (model.sample_rate != null && +model.sample_rate !== 48000) {
    throw new Error(`This model is made for ${model.sample_rate} Hz. NAM A2 models are 48000 Hz; this one was never tried on the pedal.`);
  }
  const r = namToNamb(model);
  if (r.architecture !== 'WaveNet') throw new Error(`Its smallest part is a ${r.architecture} model, not the WaveNet the pedal runs.`);
  return { namb: r.namb, text: `NAM A2, part ${r.submodel.index + 1} of ${r.submodel.count} (the smallest, as on Hotone's software), ${r.weights} weights` };
}

/** WAV bytes -> { samples, text } or throws an Error with a message for the user. */
export function prepareIr(bytes) {
  let r;
  try { r = wavToIr(bytes); } catch (e) { throw new Error(`This WAV cannot be used: ${e.message}.`); }
  const i = r.info;
  const parts = [`${i.rate} Hz`, i.float ? 'float' : `${i.bits} bit`, i.channels === 1 ? 'mono' : `${i.channels} channels, the first one is used`,
    `${Math.round(i.ms)} ms`];
  if (i.rate !== 44100) parts.push('converted to 44100 Hz');
  if (i.truncated) parts.push('cut to 46 ms');
  if (i.clipped) parts.push(`${i.clipped} samples too loud, clipped`);
  return { samples: r.samples, text: parts.join(', ') };
}
