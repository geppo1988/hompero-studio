// TONE3000 (https://www.tone3000.com/api): the user picks a tone on TONE3000's own page, in a popup, signed in with
// their own account; the app gets its file and puts it into a slot. Port of the Sonicake CFW app (lib/t3k/).
//  GET  /oauth/authorize (popup; prompt=select_tone, format nam / ir, architecture 2 for NAM)
//  POST /oauth/token     (authorization_code + PKCE verifier; refresh_token)
//  GET  /tones/{id}, GET /models?tone_id=, GET <model_url> (Bearer; one file, in memory only)
// Only the publishable key (client_id, from t3k_config.json) is used. Tokens stay in this tab (sessionStorage).
// The redirect URI (<app>/t3k_callback.html) must be registered with TONE3000 for the client_id. ?t3kmock=1 = mock.

export const SITE = 'https://www.tone3000.com';
const API = `${SITE}/api/v1`, PLACEHOLDER = 'YOUR_T3K_PUBLISHABLE_KEY', MAX_FILE = 32 * 1024 * 1024;
const K = { tokens: 't3k_tokens', flow: 't3k_pending_flow', callback: 't3k_pending_callback', notes: 'hompero_t3k_notes' };

export class T3kError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

// ---------------------------------------------------------------- config

let config = null;
/** {clientId, redirectUri, api, ready}: t3k_config.json next to the app; the placeholder means "not set up". */
export async function loadConfig(base = location.href) {
  let j = {};
  try { const r = await fetch(new URL('t3k_config.json', base), { cache: 'no-cache' }); if (r.ok) j = await r.json(); } catch { /* not set up */ }
  const pick = (k) => (typeof j[k] === 'string' && j[k].trim() && j[k].trim() !== PLACEHOLDER ? j[k].trim() : null);
  config = { clientId: pick('client_id') ?? '', redirectUri: pick('redirect_uri') ?? new URL('t3k_callback.html', base).href,
    api: (pick('api_base') ?? API).replace(/\/+$/, '') };
  config.ready = Boolean(config.clientId);
  return config;
}
export const isMock = () => new URLSearchParams(location.search).has('t3kmock');
export const available = () => isMock() || Boolean(config?.ready);
export const notSetUp = () => `TONE3000 is not set up in this copy of the app. Its owner registers the app at ${SITE} (Settings, API) with the redirect address ${config?.redirectUri ?? '<app>/t3k_callback.html'} and puts the publishable key into t3k_config.json.`;

// ---------------------------------------------------------------- PKCE and tokens

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
export const randomString = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => CHARS[b % CHARS.length]).join('');
/** BASE64URL(SHA256(verifier)) without padding (RFC 7636 S256). */
export async function challenge(verifier) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const store = {
  get: (k) => { try { return JSON.parse(sessionStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
export const signedIn = () => isMock() || Boolean(store.get(K.tokens));
export function signOut() { store.set(K.tokens, null); store.set(K.flow, null); }

/** Callback query -> {code, toneId, canceled}; throws on a foreign state or an OAuth error. */
export function parseCallback(query, expectedState) {
  const p = Object.fromEntries(new URLSearchParams(query));
  if (!expectedState || p.state !== expectedState) throw new T3kError('state', 'The TONE3000 reply does not belong to this sign-in. Nothing was done: try again.');
  const canceled = p.canceled === 'true' || p.error === 'access_denied';
  if (p.error && !canceled) throw new T3kError('auth', `TONE3000 sign-in failed: ${p.error}${p.error_description ? ` (${p.error_description})` : ''}.`);
  return { code: p.code || null, toneId: p.tone_id ? parseInt(p.tone_id, 10) : null, canceled };
}

async function http(url, init = {}, what = 'TONE3000') {
  let r;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(init.long ? 120000 : 30000) }); } catch (e) {
    throw new T3kError('network', e.name === 'TimeoutError' ? `${what} did not answer in time. Check the connection and try again.` : `${what} cannot be reached (${e.message}). Check the connection.`);
  }
  if (r.status === 429) throw new T3kError('rate', `TONE3000 asks to slow down. Wait ${r.headers.get('retry-after') ?? '60'} s and try again.`);
  return r;
}
async function token(form) {
  const r = await http(`${config.api}/oauth/token`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.access_token) throw new T3kError('auth', `TONE3000 refused the sign-in (HTTP ${r.status}${j?.error ? `, ${j.error}` : ''}).`);
  const t = { access: j.access_token, refresh: j.refresh_token ?? form.refresh_token ?? null, until: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  store.set(K.tokens, t);
  return t;
}
async function fresh(force = false) {
  const t = store.get(K.tokens);
  if (!t) throw new T3kError('signin', 'Not signed in to TONE3000.');
  if (!force && t.until - 60000 > Date.now()) return t;
  if (!t.refresh) { signOut(); throw new T3kError('signin', 'The TONE3000 session has ended: sign in again.'); }
  try { return await token({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: config.clientId }); } catch (e) {
    if (e.kind === 'auth') { signOut(); throw new T3kError('signin', 'The TONE3000 session has ended: sign in again.'); }
    throw e;
  }
}
async function authed(url, json = true) {
  let t = await fresh();
  const go = () => http(url, { long: !json, headers: { Authorization: `Bearer ${t.access}`, ...(json ? { Accept: 'application/json' } : {}) } });
  let r = await go();
  if (r.status === 401) { t = await fresh(true); r = await go(); }
  if (r.status === 401) { signOut(); throw new T3kError('signin', 'TONE3000 refused the session: sign in again.'); }
  if (!r.ok) throw new T3kError('server', r.status === 404 ? 'TONE3000 cannot find this tone or file.' : `TONE3000 answered HTTP ${r.status}.`);
  return r;
}

// ---------------------------------------------------------------- the popup

/** Opens the popup at once (it must happen in the click), then sends it to the TONE3000 picker. Resolves with the callback query. */
function popupFlow(kind) {
  const w = 520, hgt = 760, left = Math.max(0, (screen.width - w) / 2), top = Math.max(0, (screen.height - hgt) / 2);
  const win = open('about:blank', 't3k_select', `popup=yes,width=${w},height=${hgt},left=${left},top=${top}`);
  if (!win) return Promise.reject(new T3kError('popup', 'The browser blocked the TONE3000 window. Allow popups for this page and try again.'));
  return (async () => {
    const verifier = randomString(64), state = randomString(32);
    store.set(K.flow, { verifier, state, at: Date.now() });
    const q = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', code_challenge: await challenge(verifier),
      code_challenge_method: 'S256', state, prompt: 'select_tone', format: kind === 'nam' ? 'nam' : 'ir', menubar: 'true', ...(kind === 'nam' ? { architecture: '2' } : {}) });
    win.location.href = `${config.api}/oauth/authorize?${q}`;
    const query = await new Promise((resolve, reject) => {
      let channel = null, timer = 0;
      const finish = (v, bad) => { removeEventListener('message', onMsg); removeEventListener('focus', onFocus); channel?.close(); clearInterval(timer); if (bad) reject(bad); else resolve(v); };
      const onMsg = (e) => { if (e.origin === location.origin && e.data?.type === 't3k-callback') finish(e.data.query); };
      const onFocus = () => { try { const v = localStorage.getItem(K.callback); if (v != null) { localStorage.removeItem(K.callback); finish(v); } } catch { /* nothing stored */ } };
      addEventListener('message', onMsg); addEventListener('focus', onFocus);
      try { channel = new BroadcastChannel('t3k-callback'); channel.onmessage = (e) => { if (e.data?.type === 't3k-callback') { channel.postMessage({ type: 't3k-callback-ack' }); finish(e.data.query); } }; } catch { /* old browser */ }
      timer = setInterval(() => { let closed = false; try { closed = win.closed; } catch { /* cross-origin */ } if (closed) setTimeout(() => { onFocus(); finish(null, new T3kError('cancel', 'The TONE3000 window was closed.')); }, 600); }, 700);
    });
    const flow = store.get(K.flow); store.set(K.flow, null);
    return { query, flow };
  })();
}

// ---------------------------------------------------------------- one pick

/** The models of a tone that fit a slot: NAM A2 for NAM slots, IR files for IR slots. */
export function usableModels(tone, models, kind) {
  if ((tone.format ?? tone.platform ?? '').toLowerCase() !== kind) return [];
  return models.filter((m) => m.model_url && (kind === 'ir' ? m.architecture_version == null : String(m.architecture_version ?? '2') === '2'));
}
/** Default slot name from the model (else the tone), plain ASCII, at most max characters. */
export function slotNameOf(tone, model, max = 16) {
  const n = (model?.name?.trim() || tone.title || `TONE3000 ${tone.id}`).replace(/\.(nam|wav|json)$/i, '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();
  return n.slice(0, max).trim() || `T3K ${tone.id}`;
}

/** Runs the whole pick for a kind ('nam' | 'ir'). chooseModel(tone, models) -> model or null when the tone has several.
 *  Returns null (stopped) or {bytes, fileName, tone, model}. */
export async function pick(kind, { chooseModel, busy }) {
  if (isMock()) return mockPick(kind);
  if (!config?.ready) throw new T3kError('setup', notSetUp());
  const { query, flow } = await popupFlow(kind);
  const cb = parseCallback(query, flow?.state);
  if (cb.canceled && !cb.code) return null;
  if (!cb.code) throw new T3kError('auth', 'TONE3000 sent no sign-in code. Try again.');
  return busy('Reading the tone from TONE3000…', async () => {
    await token({ grant_type: 'authorization_code', code: cb.code, code_verifier: flow.verifier, redirect_uri: config.redirectUri, client_id: config.clientId });
    if (!cb.toneId) return null;
    const tone = await (await authed(`${config.api}/tones/${cb.toneId}`)).json();
    const list = await (await authed(`${config.api}/models?${new URLSearchParams({ tone_id: cb.toneId, page: 1, page_size: 100, ...(kind === 'nam' ? { architecture: '2' } : {}) })}`)).json();
    const models = usableModels(tone, Array.isArray(list) ? list : list?.data ?? [], kind);
    if (!models.length) throw new T3kError('none', `"${tone.title}" has no ${kind === 'nam' ? 'NAM A2 model' : 'IR file'}. Pick ${kind === 'nam' ? 'a NAM tone marked A2' : 'an IR tone'} instead.`);
    const model = models.length === 1 ? models[0] : await chooseModel(tone, models);
    if (!model) return null;
    const r = await authed(model.model_url, false), bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MAX_FILE) throw new T3kError('file', 'This TONE3000 file is too large (over 32 MB).');
    return { bytes, fileName: `${slotNameOf(tone, model, 60)}.${kind === 'nam' ? 'nam' : 'wav'}`, tone, model };
  });
}

// ---------------------------------------------------------------- who made what is in a slot

export const LICENSES = { t3k: 'TONE3000 licence', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0', 'cc-by-nc': 'CC BY-NC 4.0', 'cc-by-nc-sa': 'CC BY-NC-SA 4.0',
  'cc-by-nd': 'CC BY-ND 4.0', 'cc-by-nc-nd': 'CC BY-NC-ND 4.0', cco: 'CC0', cc0: 'CC0' };
const loadNotes = () => { try { return JSON.parse(localStorage.getItem(K.notes) ?? '{}'); } catch { return {}; } };
export const noteOf = (kind, slot, name) => { const n = loadNotes()[`${kind}:${slot}`]; return n && n.name === name ? n : null; };
/** Keeps creator, licence and link of what was loaded into a slot (this browser only); null forgets. */
export function remember(kind, slot, note) {
  const all = loadNotes();
  if (note) all[`${kind}:${slot}`] = note; else delete all[`${kind}:${slot}`];
  try { localStorage.setItem(K.notes, JSON.stringify(all)); } catch { /* private mode */ }
}
export const noteFor = (pickResult, name) => ({ name, tone: pickResult.tone.title, model: pickResult.model.name ?? '',
  by: pickResult.tone.user?.display_name || pickResult.tone.user?.username || 'unknown', licence: LICENSES[(pickResult.tone.license ?? '').toLowerCase()] ?? (pickResult.tone.license || 'licence not stated'),
  url: pickResult.tone.url || `${SITE}/tones/${pickResult.tone.id}` });

// ---------------------------------------------------------------- mock (?t3kmock=1): no network, made-up files

async function mockPick(kind) {
  await new Promise((r) => setTimeout(r, 500));
  const tone = { id: kind === 'nam' ? 1001 : 2002, title: kind === 'nam' ? 'Mock Plexi Crunch' : 'Mock 4x12 V30 SM57', format: kind, license: 'cc-by',
    user: { username: 'mock_creator' }, url: `${SITE}/tones/${kind === 'nam' ? 1001 : 2002}` };
  const model = { id: 1, name: tone.title, architecture_version: kind === 'nam' ? '2' : null };
  return { bytes: kind === 'nam' ? mockNam() : mockWav(), fileName: `${tone.title}.${kind === 'nam' ? 'nam' : 'wav'}`, tone, model };
}
/** A NAM A2 file with the Stage's shape and random weights (it plays noise: for trying the app only). */
export function mockNam() {
  const D = [1, 3, 7, 17, 41, 101, 239], dil = [...D, ...D, 1, 13, ...D];
  const FILMS = ['conv_pre_film', 'conv_post_film', 'input_mixin_pre_film', 'input_mixin_post_film', 'activation_pre_film', 'activation_post_film', 'layer1x1_post_film', 'head1x1_post_film'];
  const layer = (ch) => ({ input_size: 1, condition_size: 1, channels: ch, bottleneck: ch, dilations: dil, kernel_sizes: dil.map((_, i) => (i === 14 || i === 15 ? 15 : 6)),
    activation: { type: 'LeakyReLU', negative_slope: 0.01 }, gating_mode: 'none', head: { out_channels: 1, kernel_size: 16, bias: true },
    layer1x1: { active: true, groups: 1 }, head1x1: { active: false, out_channels: 1, groups: 1 }, ...Object.fromEntries(FILMS.map((f) => [f, { active: false, shift: true }])) });
  const sub = (ch, n) => ({ architecture: 'WaveNet', config: { layers: [layer(ch)], head: null, head_scale: 1 }, weights: Array.from({ length: n }, () => (Math.random() - 0.5) * 0.1) });
  const m = { version: '0.7.0', architecture: 'SlimmableContainer', sample_rate: 48000, metadata: { loudness: -18 }, config: { submodels: [{ max_value: 0.25, model: sub(3, 1871) }, { max_value: 1, model: sub(8, 10) }] } };
  return new TextEncoder().encode(JSON.stringify(m));
}
/** A short decaying 48 kHz 16-bit WAV. */
export function mockWav() {
  const n = 4800, b = new ArrayBuffer(44 + 2 * n), d = new DataView(b), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + 2 * n, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, 48000, true); d.setUint32(28, 96000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, 2 * n, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + 2 * i, Math.round(20000 * Math.exp(-i / 300) * Math.cos(i * 0.3)), true);
  return new Uint8Array(b);
}
