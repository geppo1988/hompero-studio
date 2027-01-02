// The Model Context Protocol, only the part Hompero Studio needs: a server with tools. No DOM, no Electron, no dependency.
// Used by the server inside the app (server.js, HTTP) and by the extension for Claude Desktop (bridge.js, stdio).
// Two generations of clients: "modern" (2026-07-28: no handshake, every request says its version in _meta) and "legacy" (initialize).
const MODERN = '2026-07-28', LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const VERSIONS = [MODERN, ...LEGACY], KEY = 'io.modelcontextprotocol/';

const fail = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const isId = (id) => typeof id === 'string' || Number.isInteger(id);

/**
 * One message in, one answer out: {status, body}; body null = nothing to send (a notification). status is for HTTP only.
 * server = {info: {name, version}, instructions, tools: [definitions], call(name, args, client) -> {text, isError}}.
 */
async function answer(msg, server, client = '') {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return { status: 400, body: fail(isId(msg?.id) ? msg.id : null, -32600, 'Invalid request') };
  const { id, method } = msg, params = msg.params ?? {}, meta = params._meta ?? {}, version = meta[`${KEY}protocolVersion`];
  if (id === undefined) return { status: 202, body: null };
  if (!isId(id)) return { status: 400, body: fail(null, -32600, 'Invalid request id') };
  const modern = version !== undefined;
  if (modern && version !== MODERN) return { status: 400, body: fail(id, -32022, 'Unsupported protocol version', { supported: VERSIONS, requested: String(version) }) };
  if (modern && (typeof meta[`${KEY}clientCapabilities`] !== 'object' || !meta[`${KEY}clientCapabilities`])) return { status: 400, body: fail(id, -32602, 'Missing _meta clientCapabilities') };
  const who = String(meta[`${KEY}clientInfo`]?.name ?? client);
  const ok = (result, cached = false) => ({ status: 200, body: { jsonrpc: '2.0', id, result: modern
    ? { resultType: 'complete', ...result, ...(cached ? { ttlMs: 60000, cacheScope: 'private' } : {}), _meta: { [`${KEY}serverInfo`]: server.info } } : result } });
  const about = { capabilities: { tools: {} }, ...(server.instructions ? { instructions: server.instructions } : {}) };
  if (modern && method === 'server/discover') return ok({ supportedVersions: VERSIONS, ...about }, true);
  if (!modern && method === 'initialize') return ok({ protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], ...about, serverInfo: server.info });
  if (!modern && method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: server.tools }, true);
  if (method === 'tools/call') {
    if (!server.tools.some((t) => t.name === params.name)) return { status: 200, body: fail(id, -32602, `Unknown tool: ${String(params.name).slice(0, 80)}`) };
    const args = params.arguments ?? {};
    if (typeof args !== 'object' || Array.isArray(args)) return { status: 200, body: fail(id, -32602, 'arguments must be an object') };
    let r;
    try { r = await server.call(params.name, args, who); } catch (e) { r = { text: e.message, isError: true }; }
    return ok({ content: [{ type: 'text', text: r.text }], isError: Boolean(r.isError) });
  }
  return { status: modern ? 404 : 200, body: fail(id, -32601, `Method not found: ${method.slice(0, 80)}`) };
}

module.exports = { MODERN, LEGACY, VERSIONS, KEY, answer, fail };
