// Reads one global page several times and prints it: shows bytes that change by themselves. Read only.  node page_watch.mjs 7 [times]
import { openPort } from './port.mjs';
import { StageLink } from '../../app/js/link.js';
const close = await openPort([]), n = +process.argv[2]; let link;
try { link = await StageLink.connect(() => {}); for (let i = 0; i < (+process.argv[3] || 8); i++) { console.log(Buffer.from(await link.globalPage(n)).toString('hex').replace(/../g, '$& ')); await new Promise((r) => setTimeout(r, 250)); } }
catch (e) { console.log('STOPPED:', e.message); } finally { link?.close(); close(); }
