// Agent access: a small MCP server inside the app, so that an AI agent on this computer (Claude, ChatGPT, Codex…) can use the
// same functions as the buttons. It listens only on 127.0.0.1, only while the user has it switched on, and only for clients that
// hold the key. It knows nothing about the pedal: every call goes to the page (app/js/agent/), which checks rights and values.
const http = require('node:http');
const crypto = require('node:crypto');
const { MODERN, VERSIONS, KEY, answer, fail } = require('./mcp.js');

const MAX_BODY = 1024 * 1024;
const text = (v) => { const m = /^=\?base64\?(.*)\?=$/.exec(v ?? ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v; };
const same = (a, b) => { const h = (s) => crypto.createHash('sha256').update(String(s)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

/** key() -> the current key. mcp = see answer() in mcp.js; its call() also gets an AbortSignal that fires when the client goes away. */
function createServer({ port, key, mcp }) {
  const names = new Map(); // older clients say their name only once, in initialize: remember it by their User-Agent
  const read = (req) => new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { no(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no);
  });
  const server = http.createServer(async (req, res) => {
    const send = (status, body, more = {}) => { if (res.destroyed) return; const data = body === null ? '' : JSON.stringify(body); res.writeHead(status, { ...(data ? { 'Content-Type': 'application/json' } : {}), 'Cache-Control': 'no-store', ...more }); res.end(data); };
    try {
      // a web page can never use this: browsers send Origin, and a page that renames itself to 127.0.0.1 shows in Host
      if (req.headers.origin !== undefined) return send(403, fail(null, -32600, 'Not for web pages'));
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(403, fail(null, -32600, 'Wrong host'));
      const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
      if (!token || !same(token, key())) return send(401, fail(null, -32600, 'Wrong or missing key. Copy it again from Hompero Studio: menu > Agent access'), { 'WWW-Authenticate': 'Bearer' });
      const at = new URL(req.url, 'http://x').pathname;
      if (at === '/tools' && req.method === 'GET') return send(200, { tools: mcp.tools, instructions: mcp.instructions });
      if (at !== '/mcp') return send(404, fail(null, -32600, 'Not found'));
      if (req.method !== 'POST') return send(405, fail(null, -32600, 'Only POST'), { Allow: 'POST' });
      let msg;
      try { msg = JSON.parse(await read(req)); } catch (e) { return send(e.status ?? 400, fail(null, -32700, 'Parse error')); }
      const agent = String(req.headers['user-agent'] ?? ''), meta = msg?.params?._meta?.[`${KEY}protocolVersion`], head = req.headers['mcp-protocol-version'];
      if (msg?.method === 'initialize' && msg.params?.clientInfo?.name) { names.set(agent, String(msg.params.clientInfo.name).slice(0, 60)); if (names.size > 50) names.delete(names.keys().next().value); }
      if (meta !== undefined || head === MODERN) { // the newer protocol repeats some fields in the headers: they must agree
        const bad = head !== meta ? 'MCP-Protocol-Version' : req.headers['mcp-method'] !== msg.method ? 'Mcp-Method' : msg.method === 'tools/call' && text(req.headers['mcp-name']) !== msg.params?.name ? 'Mcp-Name' : '';
        if (bad && msg?.id !== undefined) return send(400, fail(msg.id, -32020, `Header mismatch: ${bad}`));
      } else if (head !== undefined && !VERSIONS.includes(head)) return send(400, fail(msg?.id, -32022, 'Unsupported protocol version', { supported: VERSIONS, requested: head }));
      const gone = new AbortController(); res.on('close', () => { if (!res.writableEnded) gone.abort(); });
      const r = await answer(msg, { ...mcp, call: (name, args, who) => mcp.call(name, args, who, gone.signal) }, String(req.headers['x-agent'] ?? names.get(agent) ?? (agent.split(/[/ ]/)[0] || 'agent')).slice(0, 60));
      send(r.status, r.body);
    } catch (e) { send(500, fail(null, -32603, e.message)); }
  });
  server.requestTimeout = 30000; server.headersTimeout = 10000;
  return {
    listen: () => new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => { server.off('error', no); ok(); }); }),
    close: () => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections(); }),
  };
}

module.exports = { createServer };
