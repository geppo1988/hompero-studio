// Reads a real Ampero II Stage with the code of the app, through midi_bridge.py. Requests only: nothing is written to the pedal.
//   node stage_pull.mjs probe            firmware, active patch (edit state as it is), settings, name lists. Does not change patch.
//   node stage_pull.mjs full <folder>    the same + all 300 patches. The pedal goes through the patches, then returns.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { makeBackup } from '../../app/js/backup.js';
import { decodePatch, patchLabel } from '../../app/js/stage.js';
import { PAGES } from '../../app/js/globals.js';

const [mode = 'probe', folder = '.'] = process.argv.slice(2);
const closePort = await openPort();
let link;
try {
  link = await StageLink.connect((t) => console.log('log:', t));
  const p = decodePatch(link.first), scene = await link.currentScene(), full = mode === 'full';
  console.log(`firmware ${link.firmware}, active ${patchLabel(link.index)} "${p.name}", scene ${scene + 1}`);
  if (full) { mkdirSync(join(folder, 'raw'), { recursive: true }); writeFileSync(join(folder, 'raw', `active_first_${patchLabel(link.index)}.bin`), link.first); }
  if (!full) {
    for (const n of PAGES) console.log(`page ${n}:`, Buffer.from(await link.globalPage(n)).toString('hex').slice(0, 120));
    const names = await link.patchNames();
    console.log('patches', names.filter(Boolean).length, names.slice(0, 10)); console.log('user IR', (await link.irNames()).filter(Boolean)); console.log('NAM', (await link.namNames()).filter(Boolean)); console.log('clones', (await link.cloneNames()).filter(Boolean));
  } else {
    const read = link.readPatch.bind(link), active = link.index;
    link.readPatch = async (i) => { const raw = await read(i); writeFileSync(join(folder, 'raw', `${String(i).padStart(3, '0')}.bin`), raw); return raw; };
    const t0 = Date.now(), b = await makeBackup(link, { progress: (n, all) => { if (n % 25 === 0) console.log(`${n} of ${all}`); } });
    writeFileSync(join(folder, b.fileName), Buffer.from(await b.blob.arrayBuffer()));
    console.log(`${b.fileName}: ${b.manifest.patches.length} patches, failed ${JSON.stringify(b.manifest.failed)}, ${Math.round((Date.now() - t0) / 1000)} s`);
    console.log('active now', patchLabel(await link.currentIndex()), 'expected', patchLabel(active), 'damaged frames', link.dev.stats.damaged);
  }
} catch (e) { console.log('STOPPED:', e.message); process.exitCode = 1; } finally { link?.close(); closePort(); }
