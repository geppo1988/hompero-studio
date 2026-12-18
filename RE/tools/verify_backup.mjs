// node verify_backup.mjs <folder> : reads the ZIP back, compares it with the raw reads, decodes everything, lists what is unusual.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readZip } from '../../app/js/engine/zip.js';
import { decodePrst } from '../../app/js/engine/prst.js';
import { crc32 } from '../../app/js/engine/zip.js';
import { decodePatch, patchLabel, checkPatch, analyseRouting } from '../../app/js/stage.js';
import { setLibrary, effect } from '../../app/js/library.js';
setLibrary(JSON.parse(readFileSync(new URL('../../app/data/library.json', import.meta.url))));
const dir = process.argv[2], zip = await readZip(new Uint8Array(readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith('.zip')))))), m = JSON.parse(new TextDecoder().decode(zip.get('manifest.json')));
const bad = [], types = {}, unknown = new Set(), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0, own = [];
let range = 0;
for (const x of m.patches) {
  const raw = decodePrst(zip.get(x.file)), file = readFileSync(join(dir, 'raw', `${String(x.index).padStart(3, '0')}.bin`)), p = decodePatch(raw);
  if (!same(raw, file) || crc32(raw) !== x.crc32) bad.push(`${x.label} differs from the raw read`);
  if (p.name.trim() !== m.lists.patches[x.index].trim()) bad.push(`${x.label} name "${p.name}" / list "${m.lists.patches[x.index]}"`);
  const t = analyseRouting(p.routing).type; types[t] = (types[t] ?? 0) + 1;
  for (const b of p.blocks.filter((b) => !b.empty)) { const e = effect(b.code); if (!e) unknown.add(b.code.toString(16)); else for (const q of e.params) { const v = b.values[0][q.id]; if (v < q.min - 1e-3 || v > q.max + 1e-3) { range++; if (range < 8) console.log('range', x.label, e.name, q.name, v, q.min, q.max); } } }
  if (/cap/i.test(p.name)) own.push([x.label, p.name, t, p.blocks.filter((b) => !b.empty).map((b) => `${effect(b.code)?.name}${b.on[0] ? '' : '(off)'}`).join(' > '), checkPatch(p, 0, effect).filter((c) => c.level !== 'info').map((c) => c.text).join(' | ')]);
}
console.log(`${m.patches.length} patches, firmware ${m.firmware}, ${[...zip.keys()].filter((k) => k.startsWith('global/')).length} global pages; problems: ${bad.length}`, bad.slice(0, 10), types, 'unknown effects', [...unknown], 'values out of range', range);
const a = readdirSync(join(dir, 'raw')).find((f) => f.startsWith('active_first')), i = m.patches.find((x) => a.includes(x.label)).index;
console.log('active patch: edit state before the export equals the stored patch:', same(readFileSync(join(dir, 'raw', a)), readFileSync(join(dir, 'raw', `${String(i).padStart(3, '0')}.bin`))));
own.forEach((o) => console.log(o.join(' | ')));
