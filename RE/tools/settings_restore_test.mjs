// Changes two harmless settings, then restores the settings of the first backup with the app's own code. No patch is opened.
import { readFileSync } from 'node:fs';
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
import { settingChanges } from '../../app/js/globals.js';
const hex = JSON.parse(readFileSync(process.argv[2])), want = Object.fromEntries(Object.entries(hex).map(([n, h]) => [n, Uint8Array.from(Buffer.from(h, 'hex'))]));
const close = await openPort(['--live', '--settings']); let link;
const left = async () => { const c = settingChanges(await link.settingPages(), want); return `${c.list.length + Object.keys(c.eq).length} differ`; };
try { link = await StageLink.connect(() => {}); link.editing = true; console.log('start:', await left());
  await link.writeSetting(8, 3, 1); await link.writeEq({ 10: 5 }); console.log('two changed:', await left());
  console.log('restore:', JSON.stringify(await link.restoreSettings(want))); console.log('end:', await left());
} catch (e) { console.log('STOPPED:', e.message); try { await link.restoreSettings(want); console.log('end:', await left()); } catch (x) { console.log(x.message); } } finally { link?.close(); close(); }
