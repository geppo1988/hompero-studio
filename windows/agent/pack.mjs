// node pack.mjs : makes hompero.mcpb, the extension for Claude Desktop, from bridge.js, mcp.js and the app's list of tools.
import { readFileSync, writeFileSync } from 'node:fs';
import { makeZip } from '../../app/js/engine/zip.js';
import { TOOLS, INSTRUCTIONS } from '../../app/js/agent/tools.js';
const at = (p) => new URL(p, import.meta.url), { version } = JSON.parse(readFileSync(at('../package.json')));
const manifest = { manifest_version: '0.3', name: 'hompero-studio', display_name: 'Hompero Studio', version, description: 'Lets Claude work with your Hotone Ampero II through the open Hompero Studio app.',
  long_description: 'Reads patches, changes the sound live, installs and moves patches, and changes settings, through the Hompero Studio app on this computer. The app must be open with Agent access switched on. Nothing is written to the pedal before you confirm it in the app.\n\nWhat it touches: it reads one small file that Hompero Studio writes (the address and the key), and talks to the app on this computer only. It gives Claude no tool to browse files or run commands. Claude warns about full access because every local extension runs with your own rights.\n\nUnofficial: not affiliated with Hotone.',
  author: { name: 'sebastien-ashm', url: 'https://github.com/sebastien-ashm' }, homepage: 'https://geppo1988.github.io/hompero-studio/', license: 'MIT', icon: 'icon.png',
  server: { type: 'node', entry_point: 'server/bridge.js', mcp_config: { command: 'node', args: ['${__dirname}/server/bridge.js'] } },
  tools: TOOLS.map((t) => ({ name: t.name, description: t.title })), compatibility: { platforms: ['darwin', 'win32'], runtimes: { node: '>=18' } } };
const files = [['manifest.json', JSON.stringify(manifest, null, 2)], ['icon.png', new Uint8Array(readFileSync(at('../build/icon.png')))], ['server/package.json', '{ "type": "commonjs" }\n'],
  ['server/bridge.js', readFileSync(at('bridge.js'), 'utf8')], ['server/mcp.js', readFileSync(at('mcp.js'), 'utf8')], ['server/tools.json', JSON.stringify({ version, instructions: INSTRUCTIONS, tools: TOOLS })]];
writeFileSync(process.argv[2] ?? at('hompero.mcpb'), Buffer.from(await makeZip(files.map(([name, data]) => ({ name, data })), new Date(2026, 0, 1)).arrayBuffer()));
console.log(`hompero.mcpb: ${TOOLS.length} tools`);
