// Backup to one ZIP file: 300 patches, global pages, name lists. Requests only, nothing is written to the pedal.
import { encodePrst } from './engine/prst.js';
import { crc32, makeZip } from './engine/zip.js';
import { decodePatch, patchLabel } from './stage.js';
import { STAGE } from './profile.js';
import { pagesOf } from './globals.js';

export const safe = (s) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').trim() || 'unnamed';
/** File name start of each model: AmperoStage_, AmperoII_, AmperoStomp_. */
export const filePrefix = (pr) => ({ stage: 'AmperoStage', stomp: 'AmperoStomp' })[pr.id] ?? 'AmperoII';

/** One patch as a .prst file, the same format as in a backup. The model is in the name and, as always, in the patch itself. */
export function patchFile(raw, index, pr = STAGE) {
  const { name } = decodePatch(raw);
  return { fileName: `${filePrefix(pr)}_${patchLabel(index, pr)}_${safe(name)}.prst`, data: encodePrst(raw) };
}

/** A backup that holds only some patches (before a reorder): same format, so Restore from a backup puts them back. */
export function partialBackup(items, { profile: pr = STAGE, firmware = '', active = 0, why = 'Before reorder' } = {}) {
  const now = new Date(), p2 = (v) => String(v).padStart(2, '0'), files = [], patches = [];
  for (const { index: i, raw } of [...items].sort((a, b) => a.index - b.index)) {
    const { name } = decodePatch(raw), file = `patches/${patchLabel(i, pr)}-${safe(name)}.prst`;
    files.push({ name: file, data: encodePrst(raw) });
    patches.push({ index: i, label: patchLabel(i, pr), name, file, size: raw.length, crc32: crc32(raw) });
  }
  const manifest = { format: 'ampero2-stage-backup', version: 1, created: now.toISOString(), firmware, device: pr.code, model: pr.name, active, patches, lists: {}, failed: [], partial: why,
    notIncluded: ['the other patches', 'settings', 'user IR files', 'NAM files', 'Sound Clone files', 'user chain templates'] };
  files.unshift({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });
  const stamp = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}_${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
  return { blob: makeZip(files, now), fileName: `${filePrefix(pr)}_${safe(why).replace(/ /g, '_')}_${patches.length}_patches_${stamp}.zip`, manifest };
}

export async function makeBackup(link, { progress = () => {}, signal, count = (link.profile ?? STAGE).patches } = {}) {
  const pr = link.profile ?? STAGE; // Stage: A01-1 … A60-5, Ampero II: A01-1 … A75-4, Stomp: A00-1 … A99-3 (300 patches each)
  const files = [], failed = [], patches = [], lists = {}, active = await link.currentIndex();
  const read = async (what, fn) => {
    try { return await fn(); } catch (e) {
      if (e.message === 'connection closed') throw e;
      failed.push({ what, error: e.message });
      // A silent pedal stays silent until it is switched off and on: do not keep asking.
      if (failed.length >= 3) throw new Error(`stopped after 3 read errors (last: ${what}, ${e.message})`);
      return null;
    }
  };
  for (const [key, fn] of [['patches', 'patchNames'], ['userIRs', 'irNames'], ['nam', 'namNames'], ['clones', 'cloneNames']]) {
    lists[key] = await read(`list ${key}`, () => link[fn]());
  }
  for (const n of pagesOf(pr.id)) {
    const data = await read(`global page ${n}`, () => link.globalPage(n));
    if (data) files.push({ name: `global/page_${String(n).padStart(2, '0')}.bin`, data });
  }
  try {
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) throw new Error('cancelled');
      const raw = await read(patchLabel(i, pr), () => link.readPatch(i));
      if (raw) {
        const { name } = decodePatch(raw), file = `patches/${patchLabel(i, pr)}-${safe(name)}.prst`;
        files.push({ name: file, data: encodePrst(raw) });
        patches.push({ index: i, label: patchLabel(i, pr), name, file, size: raw.length, crc32: crc32(raw) });
      }
      progress(i + 1, count);
    }
  } finally {
    await link.readPatch(active).catch(() => {}); // reading selects: back to the patch that was active
  }
  const now = new Date(), p2 = (v) => String(v).padStart(2, '0');
  const manifest = { format: 'ampero2-stage-backup', version: 1, created: now.toISOString(), firmware: link.firmware, demo: link.demo && !link.copy, device: pr.code, model: pr.name, active, patches, lists, failed,
    notIncluded: ['user IR files', 'NAM files', 'Sound Clone files', 'user chain templates'],
    note: 'Restore is not available yet. Import of these .prst files in the Hotone software is not tested.' };
  files.unshift({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });
  const stamp = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}_${p2(now.getHours())}${p2(now.getMinutes())}`;
  return { blob: makeZip(files, now), fileName: `${filePrefix(pr)}_Backup_${stamp}${link.copy ? '_EDITED' : link.demo ? '_DEMO' : ''}.zip`, manifest };
}
