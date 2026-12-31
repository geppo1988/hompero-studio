// The extension for Claude Desktop (hompero.mcpb): speaks MCP over stdin/stdout and passes every call on to the running app.
// It finds the app and its key in the small file that the app writes while Agent access is on, so nothing has to be typed in.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline');
const { answer } = require('./mcp.js');

const home = os.homedir(), NAME = 'Hompero Studio';
const FILE = process.env.HOMPERO_AGENT_FILE || path.join(process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support') : process.platform === 'win32' ? process.env.APPDATA || path.join(home, 'AppData', 'Roaming') : process.env.XDG_CONFIG_HOME || path.join(home, '.config'), NAME, 'agent.json');
const known = JSON.parse(fs.readFileSync(path.join(__dirname, 'tools.json'), 'utf8')); // the same list as in the app, so it is there before the app is open
const OFF = 'Hompero Studio does not answer. Ask the user to open Hompero Studio on this computer and to switch on Agent access (menu at the top right > Agent access), then try again.';

let n = 0, client = 'Claude';
async function call(name, args, who) {
  let at;
  try { at = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { text: OFF, isError: true }; }
  if (!at.on) return { text: OFF, isError: true };
  let res;
  try {
    res = await fetch(`http://127.0.0.1:${Number(at.port)}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${at.key}`, 'X-Agent': (who || client).replace(/[^\x20-\x7e]/g, '') },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }), signal: AbortSignal.timeout(58000) });
  } catch (e) { return { text: e.name === 'TimeoutError' ? 'Hompero Studio took too long. Call get_status to see what it is doing.' : OFF, isError: true }; }
  const r = await res.json().catch(() => null);
  if (!r?.result) return { text: r?.error?.message ?? `Hompero Studio answered with an error (${res.status}).`, isError: true };
  return { text: r.result.content[0].text, isError: r.result.isError };
}

const mcp = { info: { name: 'hompero-studio', version: known.version }, instructions: known.instructions, tools: known.tools, call };
const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
let open = 0, ended = false; const finish = () => { if (ended && !open) process.exit(0); };
readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  if (m?.method === 'initialize' && m.params?.clientInfo?.name) client = String(m.params.clientInfo.name).slice(0, 60);
  open++;
  try { const r = await answer(m, mcp, client); if (r.body) out(r.body); } finally { open--; finish(); }
}).on('close', () => { ended = true; finish(); });
