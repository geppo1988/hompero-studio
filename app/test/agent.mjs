// node test/agent.mjs : Agent access without the app window: the words an agent uses, every change on a stored patch and live on a
// simulated pedal, the MCP answers for old and new clients, and the local server's locks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import http from 'node:http';
import { setLibrary, allEffects, effect, asRead } from '../js/library.js';
import { DemoLink } from '../js/demo.js';
import { StageLink, samePatch } from '../js/link.js';
import { PatchEditor } from '../js/edit.js';
import { decodePatch } from '../js/stage.js';
import { STAGE, AMPERO2, STOMP } from '../js/profile.js';
import { TOOLS, INSTRUCTIONS, LEVELS, levelOf, schemaOf, check } from '../js/agent/tools.js';
import { placeOf, placesOf, blockOf, describePatch, patchDiff, searchEffects, findEffect, findParam, valueOf, rangeText, settingRows, settingValueOf, describeSettings, mayWrite } from '../js/agent/read.js';
import { applyChanges } from '../js/agent/edits.js';
import { settingMessage } from '../js/globals.js';
import { rawValue, valueName } from '../js/settings-view.js';
import { Pedal } from './pedal.mjs';

const lib = JSON.parse(readFileSync(new URL('../data/library.json', import.meta.url), 'utf8')); setLibrary(lib);
const require = createRequire(import.meta.url), { answer, MODERN, KEY } = require('../../windows/agent/mcp.js'), { createServer } = require('../../windows/agent/server.js');
let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log(`ok  ${name}`); };
const demo = new DemoLink(lib), PAGES = {}; for (const k of [1, 2, 3, 6, 7, 8, 10]) PAGES[k] = await demo.globalPage(k);
const edited = (raw, changes, scenes = [0], o = {}) => { const e = new PatchEditor(raw); applyChanges(e, changes, scenes, o); return e.raw; };
const no = (raw, change, re, scenes = [0]) => { const before = raw.slice(); assert.throws(() => edited(raw, [change], scenes), re, JSON.stringify(change)); assert.deepEqual(raw, before); };

await ok('tools: names, rights, schemas, notes for the client', () => {
  assert.equal(new Set(TOOLS.map((t) => t.name)).size, TOOLS.length); assert.equal(levelOf('nope'), null);
  for (const t of TOOLS) {
    assert.match(t.name, /^[a-z_]{3,40}$/); assert.ok(LEVELS.includes(levelOf(t.name))); assert.ok(t.description.length < 700, `${t.name}: ${t.description.length}`); assert.equal(t.inputSchema.type, 'object');
    if (t.annotations.readOnlyHint) assert.equal(levelOf(t.name), 'read'); if (/Needs the user's OK/.test(t.description)) assert.ok(!t.annotations.readOnlyHint);
  }
  assert.ok(INSTRUCTIONS.length < 2000);
  const s = schemaOf('edit_patch'); check({ changes: [{ op: 'set_volume', value: 50 }] }, s);
  for (const [a, re] of [[{}, /"changes" is missing/], [{ changes: [] }, /1 to 200/], [{ changes: [{ op: 'x' }] }, /one of/], [{ changes: [{ op: 'set_volume', foo: 1 }] }, /not known/], [{ changes: 'x' }, /array/], [{ scene: 9, changes: [{ op: 'set_volume' }] }, /from 1 to 5/], [{ scene: 1.5, changes: [{ op: 'set_volume' }] }, /integer/], [{ changes: [{ op: 'set_volume', value: NaN }] }, /number/], [{ __proto__: null, constructor: 1, changes: [{ op: 'set_volume' }] }, /not known/], [[], /object/], [null, /object/]]) assert.throws(() => check(a, s), re);
});
await ok('places and blocks in words', () => {
  assert.equal(placeOf('A01-1', STAGE), 0); assert.equal(placeOf(' a1-2 ', STAGE), 1); assert.equal(placeOf('60-5', STAGE), 299); assert.equal(placeOf('A75-4', AMPERO2), 299); assert.equal(placeOf('A00-1', STOMP), 0); assert.equal(placeOf('A99-3', STOMP), 299);
  for (const x of ['A61-1', 'A01-6', 'A00-1', 'A01', '', 'B01-1', 'A01-1..', '-1', 'A1-0']) assert.throws(() => placeOf(x, STAGE), /not a place/);
  for (const p of [STAGE, AMPERO2, STOMP]) for (let i = 0; i < p.patches; i++) assert.equal(placeOf(p.label(i), p), i);
  assert.deepEqual(placesOf(['A01-3', 'A01-1..A01-4', 'A02-1 to A02-2'], STAGE), [2, 0, 1, 3, 5, 6]); assert.throws(() => placesOf(['A02-1..A01-1'], STAGE), /backwards/); assert.throws(() => placesOf(['A01-1..A01-2..A01-3'], STAGE), /range/);
  assert.equal(blockOf('b3'), 8); assert.throws(() => blockOf('C1'), /not a block/); assert.throws(() => blockOf('A7'), /not a block/);
});
await ok('effects by name: all of the library, the ones that exist twice need a category', () => {
  let twice = 0; for (const e of allEffects()) { try { assert.equal(findEffect(e.name).code, e.code); } catch (x) { assert.match(x.message, /say the category/); twice++; } assert.equal(findEffect(e.name.toUpperCase(), null, e.category).code, e.code); }
  assert.ok(twice > 100); assert.throws(() => findEffect('Tube Screamer 9000'), /no effect/); assert.throws(() => findEffect('Black Twin', 'Amps'), /no category/);
  assert.equal(searchEffects({}).categories.length, 18); assert.ok(searchEffects({ query: 'green drive', details: true }).effects.length); assert.equal(searchEffects({ query: 'zzzz' }).found, 0);
});
await ok('values: every parameter of every effect takes its ends, its middle and its options, and nothing outside', () => {
  let k = 0;
  for (const e of allEffects()) for (const q of effect(e.code).params) for (const p of [q, asRead(q, Array.from({ length: 25 }, (_v, i) => (effect(e.code).params.find((x) => x.id === i)?.sync ? 1 : 0)))]) {
    for (const v of [p.min, p.max, (p.min + p.max) / 2]) { const y = valueOf(p, v); assert.ok(y >= p.min - 1e-6 && y <= p.max + 1e-6, `${e.name} ${p.name} ${v} ${y}`); }
    for (const v of [p.max + 1, p.min - 1, 'loud', NaN, null, {}, '1e9']) assert.throws(() => valueOf(p, v), /not possible/, `${e.name} ${p.name} ${v}`);
    const r = rangeText(p); if (Array.isArray(r)) r.forEach((o, i) => { if (r.indexOf(o) === i && !/^-?\d+$/.test(o)) assert.equal(valueOf(p, o), p.min + i, `${e.name} ${p.name} ${o}`); }); k++;
  }
  assert.ok(k > 5000); assert.throws(() => findParam(allEffects()[0].code, 'Nope'), /no parameter/);
});

const raw = demo.patches[0], one = (c, scenes) => patchDiff(raw, edited(raw, [c], scenes));
await ok('changes on a stored patch, said back in words', () => {
  assert.deepEqual(one({ op: 'set_volume', value: 70 }, [2]), ['Scene 3: volume 66 → 70']); assert.deepEqual(one({ op: 'set_volume', value: 60 }), []);
  assert.match(one({ op: 'set_volume', value: 70 })[0], /^Scene 1, 4, 5: volume 60 → 70/); // the ones that follow scene 1
  assert.deepEqual(one({ op: 'set_param', block: 'a4', param: 'treble', value: '55' }, [0, 1, 2, 3, 4]), ['All scenes: A4 Black Twin, Treble 60 → 55']);
  assert.deepEqual(one({ op: 'set_param', block: 'A4', param: 'Bright', value: 'off' }), ['All scenes: A4 Black Twin, Bright On → Off']); assert.deepEqual(one({ op: 'set_param', block: 'A4', param: 'Bright', value: false }), ['All scenes: A4 Black Twin, Bright On → Off']);
  assert.deepEqual(one({ op: 'set_power', block: 'A3', on: true }), ['Scene 1: A3 Green Drive on']); assert.deepEqual(one({ op: 'rename_scene', name: 'Verse' }), ['Scene 1: name Clean → Verse']); assert.deepEqual(one({ op: 'rename_patch', name: 'New one' }), ['Name: Twin Split → New one']);
  assert.match(one({ op: 'set_effect', block: 'B1', effect: 'Green Drive' })[0], /^B1: empty → Green Drive/); assert.match(one({ op: 'remove_effect', block: 'A6' })[0], /^A6: Graphic EQ → empty/); assert.ok(one({ op: 'swap_blocks', block: 'A1', with: 'A2' }).length >= 2);
  assert.ok(one({ op: 'set_routing', type: 'Serial' }).some((t) => /Routing, type: Split-Mix → Serial/.test(t))); assert.ok(one({ op: 'set_input', chain: 'A', level: -3 })[0].includes('Routing, input A')); assert.ok(one({ op: 'set_output', chain: 'A', source: 'Balanced & Phones', pan: -50 })[0].startsWith('Routing, output A'));
  assert.ok(one({ op: 'set_split', place: 'before A2', levels: { 'Level B': 50 } })[0].startsWith('Routing, split')); assert.ok(one({ op: 'set_mix', levels: { Master: 60 } })[0].startsWith('Routing, mix'));
  assert.deepEqual(one({ op: 'set_footswitch', footswitch: 7, job: 'Tuner' }), ['Footswitch 7: job:Tap tempo → job:Tuner']); assert.match(one({ op: 'set_footswitch', footswitch: 7, blocks: ['A5', 'B3'] })[0], /Blocks on \/ off, blocks:A5, B3/);
  assert.deepEqual(one({ op: 'set_knob', knob: 1, target: 'A4 Bass' }), ['Quick knob 1: A4 Volume → A4 Bass']); assert.match(one({ op: 'set_exp', pedal: 1, target: 'A3 Gain', heel: 10, toe: 90, auto_off: true })[0], /^EXP 1: nothing → .*A3 Gain.*heel:10.*toe:90/);
});
await ok('changes that are not possible: refused in words, nothing changes', () => {
  for (const [c, re, sc] of [[{ op: 'set_volume', value: 101 }, /0 to 100/], [{ op: 'set_volume', value: 50.5 }, /whole/], [{ op: 'set_volume', value: '50' }, /0 to 100/], [{ op: 'set_volume' }, /needs "value"/], [{ op: 'set_tempo', value: 20 }, /40 to 300/], [{ op: 'set_param', block: 'B1', param: 'Gain', value: 1 }, /B1 is empty/], [{ op: 'set_param', block: 'A3', param: 'Gian', value: 1 }, /It has: Gain/], [{ op: 'set_param', block: 'A3', param: 'Gain', value: 1000 }, /0 to 100/],
    [{ op: 'set_effect', block: 'A4', effect: 'Nope' }, /no effect/], [{ op: 'set_effect', block: 'B1', effect: 'Black Twin' }, /AMP and PRE AMP/], [{ op: 'remove_effect', block: 'B1' }, /empty/], [{ op: 'swap_blocks', block: 'A1', with: 'A1' }, /different/], [{ op: 'rename_scene', name: 'Too long name' }, /at most 7/], [{ op: 'rename_scene', name: 'Été' }, /plain/], [{ op: 'rename_scene', name: '  ' }, /empty/], [{ op: 'rename_scene', name: 'A' }, /one scene/, [0, 1]], [{ op: 'rename_patch', name: 'x'.repeat(17) }, /at most 16/],
    [{ op: 'set_input', chain: 'B', source: 'Split' }, /set_routing|Possible/], [{ op: 'set_input', chain: 'A', level: 90 }, /-61 to 20/], [{ op: 'set_input', chain: 'A', pan: 0 }, /channel/], [{ op: 'set_output', chain: 'A', channel: 'L' }, /pan/], [{ op: 'set_output', chain: 'B', level: 0 }, /no level/], [{ op: 'set_split', place: 'after A6' }, /before the mix/], [{ op: 'set_split', levels: { 'Level C': 1 } }, /Possible: Level A/], [{ op: 'set_split', levels: { 'Level A': 101 } }, /0 to 100/],
    [{ op: 'set_footswitch', footswitch: 1, job: 'Fly' }, /Possible: Off/], [{ op: 'set_footswitch', footswitch: 1, blocks: ['B1'] }, /empty/], [{ op: 'set_footswitch', footswitch: 1, job: 'Tuner', blocks: ['A1'] }, /go with/], [{ op: 'set_knob', knob: 1, target: 'Gain' }, /not a target/], [{ op: 'set_exp', pedal: 1, heel: 3 }, /which target/], [{ op: 'set_exp', pedal: 1, target_no: 1, heel: 3 }, /moves nothing/], [{ op: 'set_exp', pedal: 1, target: 'A3 Gain', toe: 101 }, /not possible/], [{ op: 'set_volume', value: 1 }, /no scene 6/, [5]]]) no(raw, c, re, sc);
  assert.throws(() => edited(raw, [{ op: 'set_volume', value: 1 }, { op: 'set_volume', value: 1000 }]), /Change 2 \(set_volume\).*Nothing was changed/); assert.throws(() => edited(raw, [{ op: 'rename_patch', name: 'x' }], [0], { live: true }), /save_patch/);
  no(demo.patches[1], { op: 'set_mix', levels: { Master: 1 } }, /no mix/); no(demo.patches[1], { op: 'set_input', chain: 'B', source: 'Input' }, /set_routing/); no(raw, { op: 'set_output', chain: 'B', source: 'Unbalanced' }, /set_routing/);
});
await ok('a patch as data: every demo patch, no differences with itself', () => {
  for (const p of [...demo.patches, demo.empty, ...new DemoLink(lib, AMPERO2).patches, ...new DemoLink(lib, STOMP).patches]) { const d = describePatch(p); assert.equal(d.name, decodePatch(p).name); assert.deepEqual(patchDiff(p, p), []); JSON.stringify(d); assert.equal(describePatch(p, { only: 1 }).scenes.length, 1); }
  assert.deepEqual(describePatch(raw).chain.find((b) => b.block === 'A3').params.Gain, { 'scene 1': '40', 'scene 2': '40', 'scene 3': '80', 'scene 4': '40', 'scene 5': '40' });
});
await ok('settings: every value the app offers finds its way back, writable ones pass the lock of the pedal', () => {
  let k = 0; for (const pr of [STAGE, AMPERO2, STOMP]) for (const { id, row } of settingRows(pr)) { const v = rawValue(row, PAGES); if (row.options) for (const [x, name] of row.options) { assert.equal(settingValueOf(row, name), x, id); if (mayWrite(row, pr) && typeof row.at === 'number') { try { settingMessage(row.page, row.at, x, pr.id); } catch (e) { assert.notEqual(pr, STAGE, `${id} ${name}: ${e.message}`); } } k++; } if (row.kind === 'db') assert.equal(settingValueOf(row, 'Mute'), -61); if (v !== null) valueName(row, v); if (row.options || row.kind) assert.throws(() => settingValueOf(row, 'nonsense'), /not possible/); }
  assert.ok(k > 60); assert.ok(describeSettings(PAGES, STAGE).settings.length > 30); assert.equal(describeSettings(PAGES, STAGE, '48V').settings.length, 1);
});

const realTimeout = globalThis.setTimeout, quick = (on) => { globalThis.setTimeout = on ? (f, ms, ...a) => realTimeout(f, ms >= 1000 ? ms : 0, ...a) : realTimeout; };
await ok('live on the simulated pedal: every change arrives, in every scene, and equals the same change on the stored patch', async () => {
  quick(true); const list = [[{ op: 'set_volume', value: 71 }], [{ op: 'set_tempo', value: 99 }], [{ op: 'set_param', block: 'A4', param: 'Treble', value: 33 }], [{ op: 'set_power', block: 'A2', on: false }], [{ op: 'rename_scene', name: 'Verse' }], [{ op: 'set_effect', block: 'A3', effect: 'Squeezer' }], [{ op: 'set_effect', block: 'B1', effect: 'Green Drive' }, { op: 'set_param', block: 'B1', param: 'Gain', value: 66 }], [{ op: 'remove_effect', block: 'A6' }], [{ op: 'swap_blocks', block: 'A2', with: 'A3' }],
    ...['Parallel', 'Serial', 'Y-A/B', 'A/B-Y'].map((type) => [{ op: 'set_routing', type }]), [{ op: 'set_input', chain: 'A', level: -6, channel: 'R' }], [{ op: 'set_split', place: 'before A2', levels: { 'Level A': 80 } }], [{ op: 'set_mix', place: 'after A6', levels: { Master: 70, 'Pan A': -50 } }], [{ op: 'set_footswitch', footswitch: 7, job: 'Tuner' }], [{ op: 'set_footswitch', footswitch: 4, blocks: ['A5', 'A6'] }], [{ op: 'set_knob', knob: 3, target: 'Patch tempo' }], [{ op: 'set_exp', pedal: 2, target: 'A3 Gain', heel: 5, toe: 95, auto_off: true }]];
  for (const changes of list) for (const scene of [0, 2]) {
    const pedal = new Pedal(new DemoLink(lib)), link = await StageLink.connect(() => {}, { input: pedal.input, output: pedal.output }); link.editing = true; const start = await link.readPatch(0); if (scene) await link.goScene(scene);
    const e = link.editor(start, scene); applyChanges(e, changes, [scene], { live: true }); await link.push(e.out, scene);
    const now = await link.readPatch(0), want = edited(start, changes, [scene]); assert.deepEqual(pedal.wrong, [], JSON.stringify(changes)); assert.deepEqual(patchDiff(want, now), [], `${JSON.stringify(changes)} in scene ${scene + 1}`); assert.equal(pedal.scene, scene); assert.ok(patchDiff(start, now).length, JSON.stringify(changes));
    assert.ok(samePatch(pedal.patches[0], start), 'nothing is stored'); assert.deepEqual([pedal.writes, pedal.saves], [[], []]); link.close();
  }
  quick(false);
});

// ---------------------------------------------------------------- MCP
const server = { info: { name: 'x', version: '1' }, instructions: 'hello', tools: TOOLS, call: async (name, args, who) => { if (args.boom) throw new Error('boom'); return { text: `${who} ${name} ${JSON.stringify(args)}`, isError: false }; } };
const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }), meta = (v = MODERN) => ({ [`${KEY}protocolVersion`]: v, [`${KEY}clientInfo`]: { name: 'new', version: '1' }, [`${KEY}clientCapabilities`]: {} });
await ok('MCP: clients of both generations, and wrong messages', async () => {
  const a = async (m) => { const r = await answer(m, server, 'old'); return [r.status, r.body]; };
  let [s, b] = await a(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'c' } })); assert.equal(b.result.protocolVersion, '2025-06-18'); assert.equal(b.result.instructions, 'hello');
  [, b] = await a(rpc('initialize', { protocolVersion: '1999-01-01' })); assert.equal(b.result.protocolVersion, '2025-11-25'); [s, b] = await a({ jsonrpc: '2.0', method: 'notifications/initialized' }); assert.deepEqual([s, b], [202, null]); [, b] = await a(rpc('ping')); assert.deepEqual(b.result, {});
  [, b] = await a(rpc('tools/list')); assert.equal(b.result.tools.length, TOOLS.length); assert.equal(b.result.resultType, undefined); [, b] = await a(rpc('tools/call', { name: 'get_status' })); assert.equal(b.result.content[0].text, 'old get_status {}');
  [, b] = await a(rpc('server/discover', { _meta: meta() })); assert.ok(b.result.supportedVersions.includes(MODERN) && b.result.ttlMs && b.result.resultType === 'complete'); [, b] = await a(rpc('tools/call', { name: 'get_status', arguments: {}, _meta: meta() })); assert.equal(b.result.content[0].text, 'new get_status {}');
  [s, b] = await a(rpc('tools/list', { _meta: meta('2030-01-01') })); assert.deepEqual([s, b.error.code], [400, -32022]); [s, b] = await a(rpc('initialize', { _meta: meta() })); assert.deepEqual([s, b.error.code], [404, -32601]); [, b] = await a(rpc('nope')); assert.equal(b.error.code, -32601);
  [, b] = await a(rpc('tools/call', { name: 'rm' })); assert.equal(b.error.code, -32602); [, b] = await a(rpc('tools/call', { name: 'get_status', arguments: [1] })); assert.equal(b.error.code, -32602); [, b] = await a(rpc('tools/call', { name: 'get_status', arguments: { boom: 1 } })); assert.equal(b.result.isError, true);
  for (const m of [null, 1, [], {}, { jsonrpc: '1.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', id: {}, method: 'ping' }, [rpc('ping')]]) { [s] = await a(m); assert.equal(s, 400); }
});
await ok('server: only with the key, never for web pages, only on this computer', async () => {
  const port = 47873; let key = 'k'.repeat(43), gone = 0; const s = createServer({ port, key: () => key, mcp: { ...server, call: (name, args, who, signal) => (args.slow ? new Promise((r) => { signal.addEventListener('abort', () => { gone++; r({ text: 'late' }); }); }) : server.call(name, args, who)) } }); await s.listen();
  assert.equal(await createServer({ port, key: () => key, mcp: server }).listen().catch((e) => e.code), 'EADDRINUSE');
  const go = (o = {}, body = rpc('ping')) => new Promise((ok2, no2) => { const q = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', ...o, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...o.headers } }, (r) => { let t = ''; r.on('data', (c) => { t += c; }); r.on('end', () => ok2([r.statusCode, t])); }); q.on('error', no2); q.end(typeof body === 'string' ? body : JSON.stringify(body)); });
  assert.equal((await go())[0], 200); assert.equal((await go({ headers: { Authorization: 'Bearer no' } }))[0], 401); assert.equal((await go({ headers: { Authorization: '' } }))[0], 401); assert.equal((await go({ headers: { Origin: 'http://localhost:47808' } }))[0], 403); assert.equal((await go({ headers: { Origin: 'null' } }))[0], 403); assert.equal((await go({ headers: { Host: 'evil.example' } }))[0], 403);
  assert.equal((await go({ method: 'GET' }, ''))[0], 405); assert.equal((await go({ method: 'DELETE' }, ''))[0], 405); assert.equal((await go({ path: '/etc' }))[0], 404); assert.equal((await go({ path: '/tools', method: 'GET' }, ''))[0], 200); assert.equal((await go({}, '{bad'))[0], 400); assert.notEqual((await go({}, 'x'.repeat(2e6)).catch(() => [0]))[0], 200);
  const h = { 'MCP-Protocol-Version': MODERN, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'get_status' }, call = rpc('tools/call', { name: 'get_status', arguments: {}, _meta: meta() }); assert.equal((await go({ headers: h }, call))[0], 200); assert.equal((await go({ headers: { ...h, 'Mcp-Name': 'save_patch' } }, call))[0], 400); assert.equal((await go({ headers: { ...h, 'Mcp-Method': 'ping' } }, call))[0], 400); assert.equal((await go({}, call))[0], 400); assert.equal((await go({ headers: { 'MCP-Protocol-Version': '1' } }))[0], 400);
  const q = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { Authorization: `Bearer ${key}` } }); q.on('error', () => {}); q.end(JSON.stringify(rpc('tools/call', { name: 'get_status', arguments: { slow: 1 } }))); await new Promise((r) => setTimeout(r, 200)); q.destroy(); await new Promise((r) => setTimeout(r, 200)); assert.equal(gone, 1, 'a client that goes away stops its call');
  key = 'z'.repeat(43); assert.equal((await go({ headers: { Authorization: `Bearer ${'k'.repeat(43)}` } }))[0], 401); assert.equal((await go())[0], 200); await s.close(); assert.equal(await go().catch((e) => e.code), 'ECONNREFUSED');
});
console.log(`agent: ${n} checks passed`);
