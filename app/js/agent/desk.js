// What happens to an agent's call: rights, one thing at a time, jobs that wait for the user's OK, safety copies, the way back.
// Every write uses the functions of the app itself (link, reorder, backup); nothing here builds a message for the pedal.
import { decodePatch } from '../stage.js';
import { PatchEditor } from '../edit.js';
import { samePatch } from '../link.js';
import { ReorderPlan, applyPlan } from '../reorder.js';
import { partialBackup, makeBackup } from '../backup.js';
import { BackupLink } from '../demo.js';
import { readPatchFiles, checkPlaces, freeRuns } from '../install.js';
import { prepareNam, prepareIr, slotName } from '../files.js';
import { KINDS } from '../files-view.js';
import { rawValue, valueName, settingWarning, store, eqPut } from '../settings-view.js';
import { decodeEq, eqMessage, settingMessage, EQ_LIMITS } from '../globals.js';
import { sceneDiff, picked, applyCopy } from '../scenecopy.js';
import { effect } from '../library.js';
import { profileOf } from '../profile.js';
import { LEVELS, TOOLS, levelOf, schemaOf, check } from './tools.js';
import { describePatch, describeSettings, patchDiff, placeOf, placesOf, searchEffects, settingRows, settingValueOf, mayWrite } from './read.js';
import { applyChanges, usesScene } from './edits.js';

const EQ_FIRST = [0, 3, 7, 11, 15, 19, 23, 27]; // first field of each Global EQ band: on, frequency, Q, gain (globals.js)
const WAITS = 30 * 60 * 1000, RIGHTS = { read: 'read only', live: 'live changes', write: 'write (each time with the user\'s OK)' };
const plural = (n, one = 'patch', many = 'patches') => `${n} ${n === 1 ? one : many}`, bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const OPEN = new Set(['reading', 'waiting', 'running']);

/** app = the functions of app.js (see startAgent there); bridge = window.hompero.agent (files, safety copies). */
export class Desk extends EventTarget {
  constructor(app, bridge) {
    super(); Object.assign(this, { app, bridge, level: 'read', on: false, jobs: [], count: 0, files: new Map(), fileCount: 0, log: [], who: '', tail: Promise.resolve(), waits: WAITS });
  }
  changed() { this.dispatchEvent(new Event('change')); }
  note(who, text, kind = '') { this.log.push({ at: new Date(), who, text, kind }); this.log.splice(0, this.log.length - 300); if (who) this.who = who; this.changed(); }
  get active() { const j = this.jobs.at(-1); return j && OPEN.has(j.state) ? j : null; }

  /** One call of an agent -> {text, isError}. */
  async call(name, args, who = 'agent', signal = null) {
    try {
      if (!this.on) throw new Error('Agent access is off in the app');
      const schema = schemaOf(name); if (!schema) throw new Error(`there is no tool ${name}`);
      check(args, schema);
      const need = levelOf(name);
      if (LEVELS.indexOf(need) > LEVELS.indexOf(this.level)) throw new Error(`Not allowed now: this needs the right "${RIGHTS[need]}", the user gave "${RIGHTS[this.level]}". Only the user can change it, in Hompero Studio: menu at the top right > Agent access. Tell them why you need it`);
      const now = NOW[name]; // these never touch the pedal: they work while a job runs
      const work = async () => { if (signal?.aborted) throw new Error('cancelled'); if (!this.on) throw new Error('Agent access was switched off'); return TODO[name](this, args, who); };
      const result = now ? await now(this, args, signal) : await (this.tail = this.tail.catch(() => {}).then(work));
      if (!now || name === 'stop_job') this.note(who, `${titleOf(name)}${brief(args)}`);
      return { text: JSON.stringify(result), isError: false };
    } catch (e) {
      const text = this.app.message(e); this.note(who, `${titleOf(name)}${brief(args)}: ${text}`, 'bad');
      return { text, isError: true };
    }
  }

  // ---- checks before anything happens
  link() { const { link } = this.app.st; if (!link) throw new Error('No pedal is connected and the demo is not open. Use connect, or ask the user'); return link; }
  free() {
    const { st } = this.app, j = this.active;
    if (j) throw new Error(`Job ${j.id} (${j.title}) is ${SAYS[j.state]}. Follow it with get_job, or stop_job`);
    if (st.busy || st.stop) throw new Error('The app is busy with the pedal. Try again in a moment');
    if (st.ro) throw new Error('The user is reordering patches in the app. Ask them to finish first');
    if (document.querySelector('dialog[open]:not(#agent-ask), #work:not([hidden]), .row-menu')) throw new Error('The user has a dialog open in the app. Ask them to close it first');
  }
  saved() { const { st } = this.app; if (!st.link.demo && st.dirty) throw new Error('The patch that plays may have changes that are not saved (right after connecting the app cannot know), and this would lose them. Use save_patch or discard_changes first, or ask the user'); }
  writable() {
    const link = this.link(); this.free();
    if (link.copy) throw new Error('A backup file is open: it can only be read. Close it and connect the pedal, or open the demo');
    if (!this.app.canWrite()) throw new Error(`${link.profile.name}: read only`);
    return link;
  }
  live() { const link = this.link(); this.free(); const { st } = this.app; if (st.fileName) throw new Error('A patch file is open in the app, for reading only. Use open_patch first'); if (!this.app.canEdit()) throw new Error(`${link.profile.name}: read only`); return link; }
  place(t) { return placeOf(t, this.app.dev()); }
  places(list) { return placesOf(list, this.app.dev()); }
  name(i) { return this.app.st.names[i] || 'No name'; }
  empty(i) { return this.app.isEmptyName(this.app.st.names[i]); }

  /** Reads patches (the pedal switches to each one), then goes back to the one that played. */
  async readAll(list, { job = null, text = 'Reading patches…' } = {}) {
    const { app } = this, { st } = app, { link } = st, home = st.index, scene = st.scene, out = new Map();
    await app.job(text, async (signal) => {
      try {
        for (const i of list) { if (signal.aborted) throw new Error('stopped'); job?.step(out.size, list.length, `Reading ${app.label(i)}`); if (!out.has(i)) out.set(i, await link.readPatch(i)); }
      } finally { if (st.link === link) await app.home(home, scene); }
    });
    return out;
  }

  // ---- jobs
  /** plan(job) reads what it needs and returns {title, text, lines, warnings, yes, go(job), dirty (allowed with unsaved changes), quiet (no window while it runs), own (it calls app.job itself)};
   * without `yes` go() runs at once. go() returns {text, undo, ...data for the agent}. */
  async start(tool, title, who, plan) {
    const job = Object.assign(new Job(this), { id: ++this.count, tool, title, who, link: this.app.st.link });
    this.jobs.push(job); this.jobs.splice(0, this.jobs.length - 40); this.changed();
    job.done = this.#work(job, plan); await job.wait(6000, 'reading');
    return job.show();
  }
  async #work(job, plan) {
    try {
      job.plan = await plan(job);
      if (job.stopped) throw new Error('stopped');
      if (job.plan.yes) {
        job.title = job.plan.title.replace(/\?$/, ''); job.set('waiting'); this.note(job.who, `Asks: ${job.title}`, 'ask'); this.bridge.attention?.();
        const said = await new Promise((ok) => { job.answer = ok; job.timer = setTimeout(() => ok('expired'), this.waits); }); clearTimeout(job.timer); job.answer = null;
        if (said !== 'yes') { job.text = { no: 'The user refused. Ask what they want instead; do not send the same again.', expired: 'Nobody answered in the app for 30 minutes: taken back. Nothing was written.', gone: 'The connection changed: taken back. Nothing was written.', off: 'Agent access or the right to write was switched off: taken back. Nothing was written.', stop: 'Taken back. Nothing was written.' }[said]; job.set(said === 'no' ? 'refused' : 'stopped'); this.note(job.who, `${job.title}: ${said === 'no' ? 'refused' : 'taken back'}`, 'bad'); return; }
      }
      job.set('running');
      const r = job.plan.own || !job.plan.yes ? await job.plan.go(job) : await this.app.job(`${job.title}…`, (signal) => job.plan.go(job, signal));
      const { text, undo, ...data } = r; Object.assign(job, { text, undo: undo ?? null, data }); job.set(r.stopped ? 'stopped' : r.failed ? 'failed' : 'done'); this.note(job.who, `${job.title}: ${text}`, r.failed || r.stopped ? 'bad' : 'good');
    } catch (e) { const stop = e.message === 'stopped' || e.message === 'cancelled'; job.text = stop ? 'Stopped.' : this.app.message(e); job.set(stop ? 'stopped' : 'failed'); this.note(job.who, `${job.title}: ${job.text}`, 'bad'); }
  }
  /** The user's click on Apply. Returns why not, or null. */
  approve(job) {
    const { st } = this.app;
    if (job.state !== 'waiting' || !job.answer) return 'This request is no longer open.';
    if (st.link !== job.link) { job.answer('gone'); return null; }
    if (st.busy || st.stop) return 'The app is busy with the pedal. Try again in a moment.';
    if (st.ro) return 'You are reordering patches: apply or cancel that first.';
    if (!st.link.demo && st.dirty && !job.plan.dirty) return 'The patch that plays has changes that are not saved. Press "Decide later", save them or open the patch again, then come back.';
    job.answer('yes'); return null;
  }
  refuse(job) { job.answer?.('no'); }
  stop(why = 'stop') { const j = this.active; if (!j) return false; j.stopped = true; if (j.answer) j.answer(why); else if (j.state !== 'waiting') this.app.st.stop?.abort(); return true; }
  /** Called at every change of the connection, and when the user changes the rights. */
  look() { const j = this.active; if (j && this.app.st.link !== j.link) this.stop('gone'); }
  setLevel(level) { this.level = level; const j = this.active; if (j && LEVELS.indexOf(levelOf(j.tool)) > LEVELS.indexOf(level)) this.stop('off'); this.note('', `Rights: ${RIGHTS[level]}`); }
  setOn(on) { if (this.on === on) return; this.on = on; if (!on) this.stop('off'); this.note('', on ? 'Agent access is on' : 'Agent access is off'); }

  // ---- writing patches: read, compare, copy, write, check
  /**
   * list = [{i, raw}]: raw goes into place i. was = Map(i -> what the place held when the plan was made), or names = the list of names at that time.
   * Returns {text, undo, …}. Nothing is written when a place changed or the safety copy cannot be saved.
   */
  async write(job, signal, list, { was = null, names = null, why, skipChanged = false }) {
    const { app } = this, { st } = app, { link } = st, home = st.index, by = new Map(list.map((x) => [x.i, x.raw])), total = 2 * list.length; let copy = '', n = 0; const left = [];
    const r = await applyPlan(list.map(({ i }) => ({ to: i, from: i })), { signal, read: (i) => link.readPatch(i),
      write: async (i) => { if (left.includes(i)) return; await link.restorePatch(i, by.get(i)); },
      progress: (what, _k, i) => job.step(++n, total, `${what === 'read' ? 'Checking' : 'Written and checked:'} ${app.label(i)}`),
      beforeWrite: async (before) => {
        if (was) { for (const [i, raw] of before) if (was.has(i) && !samePatch(raw, was.get(i))) { if (skipChanged) left.push(i); else throw new Error(`${app.label(i)} changed since the plan was made: nothing was written. Make a new plan`); } } else checkPlaces(before, names, app);
        copy = await this.copy([...before].map(([index, raw]) => ({ index, raw })), why);
      } });
    st.undo = []; await app.home(home, 0, true);
    const written = r.written.filter((i) => !left.includes(i)), all = list.length - left.length;
    return { ...ended(r, `${written.length} of ${plural(all)} written and checked.${left.length ? ` Left alone, because they changed since: ${left.map((i) => app.label(i)).join(', ')}.` : ''}`, app), places: written.map((i) => app.label(i)), safety_copy: copy,
      undo: written.length ? { link, kind: 'patches', before: new Map(written.map((i) => [i, r.before.get(i)])), after: new Map(written.map((i) => [i, by.get(i)])) } : null };
  }
  /** Saves patches as they are now, in the app's own folder. An error here stops the job before anything is written. */
  async copy(items, why) {
    const { st } = this.app, f = partialBackup(items, { profile: st.link.profile, firmware: st.link.firmware, active: st.index ?? 0, why });
    try { return await this.bridge.save('copy', f.fileName, await bytesOf(f.blob)); } catch (e) { throw new Error(`the safety copy could not be saved (${e.message}): nothing was written`); }
  }
  /** The plan that undoes a job. */
  backPlan(old) {
    const u = old.undo, { app } = this, { st } = app;
    if (!u) throw new Error(`Job ${old.id} has nothing that can be put back`);
    if (u.link !== st.link) throw new Error(`Job ${old.id} belongs to an earlier connection. Its safety copy can be restored with restore_backup${old.data?.safety_copy ? `: ${old.data.safety_copy}` : ''}`);
    if (u.kind === 'settings') return { title: `Put ${plural(u.list.length, 'setting')} back`.replace('patches', 'settings'), text: `Undoes "${old.title}".`, lines: u.list.map((x) => ({ text: x.id, note: `${x.show[1]} → ${x.show[0]}` })), warnings: [], yes: 'Put back', dirty: true, go: async (job, signal) => { const r = await this.writeSettings(job, signal, u.list.map((x) => ({ ...x, from: x.to, to: x.from, show: [x.show[1], x.show[0]] }))); old.undo = null; return { ...r, undo: null }; } };
    return { title: `Put ${[u.before.size && plural(u.before.size), u.pages && 'the settings'].filter(Boolean).join(' and ')} back`, text: `Undoes "${old.title}". Each place gets the patch it held before.`, lines: [...u.before].map(([i, raw]) => ({ place: app.label(i), text: decodePatch(raw).name, note: `replaces ${this.name(i)}` })), warnings: [], yes: 'Put everything back',
      go: async (job, signal) => { const r = u.before.size ? await this.write(job, signal, [...u.before].map(([i, raw]) => ({ i, raw })), { was: u.after, why: 'Before putting back', skipChanged: true }) : { text: '' }; if (u.pages && !r.failed && !r.stopped) { const x = await u.link.restoreSettings(u.pages); st.pages = null; r.text = `${r.text} Settings: ${x.changed} put back.`.trim(); } if (!r.failed && !r.stopped) old.undo = null; return { ...r, undo: null }; } };
  }
  /** The button "Put everything back" in the app: the click is the OK. */
  putBack(old, who = 'You') { this.free(); if (old.undo?.kind !== 'settings') this.saved(); const plan = this.backPlan(old); return this.start('put_back', plan.title, who, async () => ({ ...plan, yes: null, own: true, go: (job) => this.app.job(`${plan.title}…`, (signal) => plan.go(job, signal)) })); }

  // ---- settings
  async pages() {
    const { app } = this, { st } = app, link = this.link();
    if (link.demo && st.pages) return st.pages;
    await app.job('Reading the settings…', async () => { const p = {}; for (const n of [1, 2, 3, 6, 7, 8, 10]) p[n] = await link.globalPage(n); st.pages = p; });
    return st.pages;
  }
  /** list = [{id, row | field, from, to, show}]; field = number in the Global EQ. */
  async writeSettings(job, signal, list) {
    const { app } = this, { st } = app, { link } = st, done = []; let error = null;
    const get = (x) => (x.field === undefined ? rawValue(x.row, st.pages) : eqField(st.pages[3], x.field));
    try {
      if (!link.demo) st.pages = await link.settingPages();
      for (const x of list) if (get(x) !== x.from) throw new Error(`${x.id} changed since the plan was made: nothing was written`);
      for (const x of list) {
        if (signal.aborted) throw new Error('stopped');
        job.step(done.length, list.length, x.id);
        if (link.demo) { if (x.field === undefined) store(x.row, x.to, { pages: st.pages, extra: st.extra }); else eqPut(st.pages[3], x.field + 1, x.to); } else if (x.field !== undefined) st.pages[3] = await link.writeEq({ [x.field]: x.to });
        else if (['eq', 'eqout', 'eqvol'].includes(x.row.at)) st.pages[3] = await link.writeEq({ [{ eq: 'main', eqout: 'output', eqvol: 30 }[x.row.at]]: x.to }); else st.pages[x.row.page] = await link.writeSetting(x.row.page, x.row.at, x.to);
        done.push(x);
      }
    } catch (e) { error = e; if (!link.demo) st.pages = null; }
    return { ...ended({ error }, `${done.length} of ${list.length} settings written and checked.`, app), undo: done.length ? { link, kind: 'settings', list: [...done].reverse() } : null };
  }
}
const eqField = (page, i) => new DataView(page.buffer, page.byteOffset, page.byteLength).getFloat32(4 * (i + 1), true);
const ended = (r, text, app) => (!r.error ? { text } : r.error.message === 'stopped' ? { text: `Stopped. ${text}`, stopped: true } : { text: `${app.message(r.error)}. ${text}`.replace('..', '.'), failed: true });
const titleOf = (name) => TOOLS.find((t) => t.name === name)?.title ?? name;
const brief = (a) => { const t = Object.entries(a ?? {}).filter(([k]) => k !== 'wait_seconds').map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', '); return t ? ` (${t.length > 160 ? `${t.slice(0, 160)}…` : t})` : ''; };
const SAYS = { reading: 'reading', waiting: 'waiting for the user\'s OK in the app', running: 'running', done: 'done', refused: 'refused by the user', stopped: 'stopped', failed: 'failed' };

class Job {
  constructor(desk) { Object.assign(this, { desk, state: 'reading', text: '', at: 0, of: 0, stopped: false, undo: null, data: {}, plan: null, listeners: new Set() }); }
  set(state) { this.state = state; if (!OPEN.has(state)) { this.ended = new Date(); } for (const f of [...this.listeners]) f(); this.desk.changed(); }
  step(at, of, text) { Object.assign(this, { at, of, now: text }); this.desk.dispatchEvent(new Event('step')); }
  /** Until the state is no longer `from`, or ms are over. */
  wait(ms, from = this.state) { return new Promise((ok) => { const end = () => { if (this.state === from && t) return; clearTimeout(t); this.listeners.delete(end); ok(); }; let t = setTimeout(() => { t = null; end(); }, ms); this.listeners.add(end); if (this.state !== from) end(); }); }
  show() {
    const p = this.plan, max = 40;
    return { job: this.id, what: this.title, state: SAYS[this.state], ...(this.now && ['reading', 'running'].includes(this.state) ? { progress: `${this.at} of ${this.of}: ${this.now}` } : {}), ...(this.text ? { result: this.text } : {}), ...(this.state === 'waiting' ? { plan: p.lines.slice(0, max).map((l) => [l.place, l.text, l.note].filter(Boolean).join(' | ')), ...(p.lines.length > max ? { plan_more: p.lines.length - max } : {}), ...(p.warnings.length ? { warnings: p.warnings } : {}), next: 'Tell the user what waits for their OK in Hompero Studio, then use get_job.' } : {}),
      ...(OPEN.has(this.state) ? {} : { ...this.data, ...(this.undo ? { undo: `put_back with job ${this.id}` } : {}) }) };
  }
}

// ---------------------------------------------------------------- tools that never touch the pedal

const NOW = {
  get_status(d) {
    const { st, label } = d.app, l = st.link, j = d.active;
    return { rights: RIGHTS[d.level], connected: l ? (l.copy ? 'a backup file, read only' : l.demo ? 'demo (a simulated pedal)' : `${l.profile.name} over ${l.bluetooth ? 'Bluetooth' : 'USB'}`) : 'nothing', ...(l ? { firmware: l.firmware, ...(st.patch ? { patch: st.fileName ? `file ${st.fileName}` : label(st.index), name: st.patch.name, scene: st.scene + 1, scene_name: st.patch.scenes[st.scene]?.name } : {}), unsaved_changes: l.demo ? 'none: the demo keeps every change until it is closed' : st.dirty ? 'yes, or not known' : 'no', places: `${label(0)} to ${label(l.profile.patches - 1)}`, empty_places: st.names.filter(d.app.isEmptyName).length } : {}),
      busy: st.busy, job: j ? j.show() : 'none', loaded_files: d.files.size };
  },
  async get_job(d, { job, wait_seconds: s = 20 }, signal) {
    const j = job === undefined ? d.jobs.at(-1) : d.jobs.find((x) => x.id === job);
    if (!j) throw new Error(job === undefined ? 'There was no job yet' : `There is no job ${job}`);
    if (OPEN.has(j.state) && s) await Promise.race([j.wait(s * 1000), new Promise((ok) => signal?.addEventListener('abort', ok))]);
    return j.show();
  },
  stop_job(d) { if (!d.stop()) throw new Error('No job is open'); return { stopping: true, next: 'get_job shows how far it came' }; },
  search_effects(_d, a) { return searchEffects(a); },
  list_patches(d, { search = '', places, empty }) {
    const { st, label, isEmptyName } = d.app; d.link();
    const q = search.toLowerCase(), all = st.names.map((n, i) => ({ i, n })), of = places ? new Set(d.places(places)) : null;
    const hit = all.filter(({ i, n }) => (!of || of.has(i)) && (empty === undefined ? of || !isEmptyName(n) : isEmptyName(n) === empty) && n.toLowerCase().includes(q));
    return { patches: Object.fromEntries(hit.map(({ i, n }) => [label(i), isEmptyName(n) ? '(empty)' : n])), empty_places: all.filter(({ n }) => isEmptyName(n)).length, playing: st.index === null ? null : label(st.index) };
  },
  list_files(d) { const { lists } = d.app.st; d.link(); const of = (l) => Object.fromEntries((l ?? []).map((n, i) => [i + 1, n]).filter(([, n]) => n)); return { nam: of(lists.nam), ir: of(lists.ir), sound_clones: of(lists.clone), slots: 'NAM 30, IR 50, Sound Clones 30: the others are empty' }; },
};

// ---------------------------------------------------------------- tools that use the pedal, one after the other

/** After a live change: what is really different now, by the pedal's own word. */
const liveResult = (d, before) => ({ patch: d.app.label(d.app.st.index), scene: d.app.st.scene + 1, changed: patchDiff(before, d.app.st.raw, d.app.st.lists), ...(d.app.st.link.demo ? {} : { note: 'Heard now, not saved.' }) });
async function toScene(d, n) {
  const { st } = d.app, N = st.patch.scenes.length;
  if (n >= N) throw new Error(`There is no scene ${n + 1}: this pedal has ${N}`);
  if (st.scene !== n) { await d.app.toScene(n); if (st.scene !== n) throw new Error(`The pedal did not go to scene ${n + 1}`); }
}
/** The pedal version as a plan for `write`: lines with every difference. */
function planChanges(d, list, title, yes, why, warnings = []) {
  const { app } = d, lines = list.flatMap(({ i, was, raw }) => { const c = patchDiff(was, raw, app.st.lists); return [{ place: app.label(i), text: decodePatch(was).name, note: `${c.length} change${c.length === 1 ? '' : 's'}` }, ...c.map((text) => ({ text, more: true }))]; });
  return { title, text: 'Only these places are written. The app reads each one again, saves a safety copy, writes, and reads back to check.', lines, warnings, yes, go: (job, signal) => d.write(job, signal, list, { was: new Map(list.map((x) => [x.i, x.was])), why }) };
}
const SHUFFLE = 'A MIDI controller or a setlist that calls patches by number will get other sounds.';

const TODO = {
  // ---- read
  async connect(d, { target }) {
    const { app } = d, { st } = app; d.free();
    if (st.link) throw new Error('Something is open already (see get_status). Only the user can disconnect it, from the menu');
    await app.open(target);
    if (!st.link) throw new Error(`Not connected: ${app.said()}. Is the pedal on, the USB cable in and the Hotone software closed?`);
    return NOW.get_status(d);
  },
  async read_patch(d, { patch, scene }) {
    const link = d.link(), { st, label } = d.app, i = patch === undefined ? st.index : d.place(patch), only = scene === undefined ? null : scene - 1; let raw = st.raw;
    if (only !== null && only >= link.profile.scenes) throw new Error(`There is no scene ${scene}: this pedal has ${link.profile.scenes}`);
    if (patch !== undefined && (i !== st.index || st.fileName)) { d.free(); d.saved(); raw = (await d.readAll([i], { text: `Reading ${label(i)}…` })).get(i); } else if (!link.demo && !st.fileName) { d.free(); await d.app.reread(); raw = st.raw; }
    return { patch: st.fileName && patch === undefined ? `file ${st.fileName}` : label(i), ...describePatch(raw, { lists: st.lists, only }) };
  },
  async read_settings(d, { search = '' }) { const link = d.link(); d.free(); if (link.copy === true && !link.pages?.[1]) throw new Error('This backup holds no settings'); return describeSettings(await d.pages(), link.profile, search); },
  async backup_pedal(d, _a, who) {
    const link = d.link(); d.free(); d.saved(); if (link.copy) throw new Error('This is a backup already');
    return d.start('backup_pedal', 'Back up the pedal', who, async () => ({ lines: [], warnings: [], go: async (job) => {
      const { st } = d.app, scene = st.scene; let r;
      await d.app.job('Backup running…', async (signal) => { try { r = await makeBackup(link, { signal, progress: (n, all) => job.step(n, all, 'patches read') }); } finally { if (st.link === link) await d.app.home(st.index, scene); } });
      const file = await d.bridge.save('copy', r.fileName, await bytesOf(r.blob)), bad = r.manifest.failed.length;
      return { text: `${plural(r.manifest.patches.length)} and the settings saved.${bad ? ` ${bad} items could not be read.` : ''} NAM, IR and clone files themselves are not included.`, file, failed: bad > 0 };
    } }));
  },

  // ---- live
  async open_patch(d, { patch }) {
    const link = d.link(), i = d.place(patch), { st, label } = d.app; d.free();
    if (i !== st.index || st.fileName) { d.saved(); await d.app.job(`Reading ${label(i)}…`, () => d.app.load(i)); }
    return { open: label(i), name: st.patch.name, scene: st.scene + 1, demo: Boolean(link.demo) };
  },
  async go_to_scene(d, { scene }) { d.live(); await toScene(d, scene - 1); const { st } = d.app; return { scene: st.scene + 1, name: st.patch.scenes[st.scene].name }; },
  async edit_patch(d, { scene, changes }) {
    const link = d.live(), { st } = d.app, n = scene === undefined ? st.scene : scene - 1;
    if (n >= link.profile.scenes) throw new Error(`There is no scene ${scene}: this pedal has ${link.profile.scenes}`);
    // first on a copy, with the editor of the pedal: a change that is not possible is found before anything is sent
    const named = changes.some((c) => c.op === 'rename_scene'), probe = link.demo ? new PatchEditor(st.raw) : link.editor(st.raw, n); applyChanges(probe, changes, [n], { live: true });
    if (scene !== undefined && (usesScene(changes) || named)) await toScene(d, n);
    const before = st.raw, at = st.index;
    await d.app.change((e) => applyChanges(e, changes, [n], { live: true }));
    if (st.index !== at) throw new Error('The patch was changed on the pedal meanwhile. Look with get_status');
    d.app.keepName(); return liveResult(d, before);
  },
  async copy_scene(d, { from, to, name_too: name = false }) {
    d.live(); const { st } = d.app, N = st.patch.scenes.length, a = from - 1, b = to - 1;
    if (a === b) throw new Error('Two different scenes are needed'); if (Math.max(a, b) >= N) throw new Error(`This pedal has ${N} scenes`);
    await toScene(d, b); const before = st.raw, changes = picked(sceneDiff(st.patch, a, b, (c) => effect(c)?.params ?? []), new Set(), { name });
    if (!changes.length) return { changed: [], note: 'The two scenes are the same already' };
    await d.app.change((e) => applyCopy(e, b, changes)); return liveResult(d, before);
  },
  async undo_edit(d) {
    d.live(); const { st } = d.app, n = st.undo.length, before = st.raw, at = st.index;
    if (!n) throw new Error('There is nothing to undo');
    if (st.undo.at(-1).index !== at) throw new Error('The last change was in another patch. Undo works on the patch that plays');
    await d.app.undo(); if (st.undo.length >= n) throw new Error(d.app.said(true));
    d.app.keepName(); return liveResult(d, before);
  },
  async discard_changes(d, _a, who) {
    const link = d.live(), { st, label } = d.app; if (link.demo) throw new Error('The demo keeps every change at once: use undo_edit'); if (!st.dirty) throw new Error('There are no unsaved changes');
    const i = st.index, known = d.app.stored(), lines = known ? patchDiff(known, st.raw, st.lists).map((text) => ({ text, more: true })) : [];
    return d.start('discard_changes', `Drop the changes in ${label(i)}`, who, async () => ({ title: `Drop the changes in ${label(i)} ${st.patch.name}?`, text: `The pedal opens ${label(i)} again as it is stored.${known ? ' These changes are lost:' : ' The app was connected when the patch was already open, so it cannot say if there are changes.'}`, lines, warnings: [], yes: 'Drop the changes', dirty: true,
      go: async () => { if (st.index !== i) throw new Error('another patch is open now'); await link.readPatch(i ? i - 1 : 1); await d.app.load(i); st.undo = []; return { text: `${label(i)} is open again as it is stored.` }; } }));
  },

  // ---- write
  async save_patch(d, { name }, who) {
    const link = d.writable(), { st, label } = d.app, i = st.index; if (st.fileName) throw new Error('A patch file is open in the app, not a patch of the pedal');
    const to = name === undefined ? st.patch.name : name.trim(); if (!to || !/^[\x20-\x7e]+$/.test(to)) throw new Error('The name needs plain letters, numbers or signs (no accents)');
    if (link.demo) { if (to === st.patch.name) return { note: 'The demo keeps every change at once: nothing to save' }; const before = st.raw; await d.app.change((e) => e.name(to)); d.app.keepName(); return liveResult(d, before); }
    const raw = st.raw, known = d.app.stored(), old = d.name(i), lines = [{ place: label(i), text: to, note: old === to ? 'same name' : `was ${old}` }, ...(known ? patchDiff(known, raw, st.lists).filter((t) => !t.startsWith('Name:')).map((text) => ({ text, more: true })) : [])];
    return d.start('save_patch', `Save ${label(i)}`, who, async () => ({ title: `Save "${to}" in ${label(i)}?`, text: 'Stores the patch as it sounds now.', lines, dirty: true, yes: `Save to ${label(i)}`, warnings: known ? [] : ['The version from before cannot be kept: the patch was already open when the app connected. A backup may hold it.'],
      go: async () => {
        if (st.index !== i || !samePatch(st.raw, raw)) throw new Error('the patch changed since the plan was made: nothing was saved');
        const file = known ? await d.copy([{ index: i, raw: known }], 'Before save') : '';
        const now = await d.app.save(i, to); return { text: `Saved in ${label(i)}.`, ...(file ? { safety_copy: file } : {}), undo: known ? { link, kind: 'patches', before: new Map([[i, known]]), after: new Map([[i, now]]) } : null };
      } }));
  },
  async edit_stored_patches(d, { patches, scenes, changes }, who) {
    d.writable(); d.saved(); const { app } = d, list = d.places(patches), at = [...new Set((scenes ?? [1]).map((n) => n - 1))].sort((a, b) => a - b), gone = list.filter((i) => d.empty(i));
    if (gone.length) throw new Error(`Empty: ${gone.map(app.label).join(', ')}. Leave these places out`);
    return d.start('edit_stored_patches', `Change ${plural(list.length)}`, who, async (job) => {
      const raws = await d.readAll(list, { job }), out = [], bad = [];
      for (const [i, was] of raws) { const e = new PatchEditor(was); try { applyChanges(e, changes, at); if (!samePatch(e.raw, was)) out.push({ i, was, raw: e.raw }); } catch (x) { bad.push(`${app.label(i)}: ${x.message}`); } }
      if (bad.length) throw new Error(`Not possible in ${plural(bad.length)}: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? ` and ${bad.length - 5} more` : ''}`);
      if (!out.length) throw new Error('Nothing would change: the patches are like this already');
      return planChanges(d, out, `Change ${plural(out.length)}?`, `Write ${plural(out.length)}`, 'Before changes');
    });
  },
  async move_patches(d, { steps }, who) {
    d.writable(); d.saved(); const { app } = d, pr = app.dev(), plan = new ReorderPlan(pr.patches, pr.perBank);
    steps.forEach((s, k) => {
      if (Boolean(s.swap) === Boolean(s.move)) throw new Error(`Step ${k + 1}: give either "move" with "before", or "swap"`);
      if (s.swap) { if (!plan.swap(...s.swap.map((x) => d.place(x)))) throw new Error(`Step ${k + 1}: two different places are needed`); return; }
      if (s.before === undefined) throw new Error(`Step ${k + 1}: "before" is missing (a place, or "end")`);
      if (!plan.moveMany(d.places(s.move), /^end$/i.test(s.before.trim()) ? pr.patches : d.place(s.before))) throw new Error(`Step ${k + 1}: these patches are already there`);
    });
    const changes = plan.changes(); if (!changes.length) throw new Error('Nothing would move');
    return d.start('move_patches', `Reorder ${plural(changes.length)}`, who, async () => {
      await app.names(); const { st } = app, names = [...st.names];
      return { title: `Reorder: ${plural(changes.length, 'place changes', 'places change')}?`, text: 'Each of these places gets the patch shown. The app reads them all, saves a safety copy, writes, and reads back to check.', lines: changes.map(({ to, from }) => ({ place: app.label(to), text: names[from] || 'No name', note: `← ${app.label(from)}` })), warnings: [SHUFFLE], yes: `Write ${plural(changes.length)}`,
        go: async (job, signal) => {
          const { link } = st, home = st.index, total = new Set(changes.flatMap((c) => [c.to, c.from])).size + changes.length; let copy = '', n = 0;
          const r = await applyPlan(changes, { signal, read: (i) => link.readPatch(i), write: (i, raw) => link.restorePatch(i, raw), progress: (what, _k, to) => job.step(++n, total, `${what === 'read' ? 'Reading' : 'Written and checked:'} ${app.label(to)}`),
            beforeWrite: async (before) => { checkPlaces(before, names, app); copy = await d.copy([...before].map(([index, raw]) => ({ index, raw })), 'Before reorder'); } });
          const at = plan.at.indexOf(home); st.undo = []; await app.home(r.written.includes(at) ? at : home, 0, true); const from = new Map(changes.map((c) => [c.to, c.from]));
          return { ...ended(r, `${r.written.length} of ${changes.length} places written and checked.`, app), safety_copy: copy, undo: r.written.length ? { link, kind: 'patches', before: new Map(r.written.map((i) => [i, r.before.get(i)])), after: new Map(r.written.map((i) => [i, r.before.get(from.get(i))])) } : null };
        } };
    });
  },
  async copy_patches(d, { copies, replace = false }, who) {
    d.writable(); d.saved(); const { app } = d, list = copies.map((c) => ({ from: d.place(c.from), to: d.place(c.to) })); await app.names();
    if (new Set(list.map((x) => x.to)).size !== list.length) throw new Error('A place is named twice as "to"');
    const same = list.find((x) => x.from === x.to), none = list.find((x) => d.empty(x.from)), full = list.filter((x) => !d.empty(x.to));
    if (same) throw new Error(`${app.label(same.to)}: from and to are the same`); if (none) throw new Error(`${app.label(none.from)} is empty`);
    if (full.length && !replace) throw new Error(`Not empty: ${full.map((x) => `${app.label(x.to)} ${d.name(x.to)}`).join(', ')}. Choose empty places, or ask the user and set replace`);
    return d.start('copy_patches', `Copy ${plural(list.length)}`, who, async (job) => {
      const raws = await d.readAll([...new Set(list.flatMap((x) => [x.from, x.to]))], { job });
      return { title: `Copy ${plural(list.length)}?`, text: 'The patches stay where they are; the places below get a copy.', lines: list.map(({ from, to }) => ({ place: app.label(to), text: d.name(from), note: d.empty(to) ? `from ${app.label(from)}` : `from ${app.label(from)}, replaces ${d.name(to)}`, warn: !d.empty(to) })), warnings: full.length ? [`${plural(full.length)} on the pedal will be replaced.`] : [], yes: `Write ${plural(list.length)}`,
        go: (j, signal) => d.write(j, signal, list.map(({ from, to }) => ({ i: to, raw: raws.get(from) })), { was: raws, why: 'Before copy' }) };
    });
  },
  async clear_patches(d, { patches }, who) {
    d.writable(); d.saved(); const { app } = d; await app.names(); const { st } = app, list = d.places(patches).filter((i) => !d.empty(i)), free = st.names.map((_n, i) => i).filter((i) => d.empty(i)).at(-1);
    if (!list.length) throw new Error('These places are empty already'); if (free === undefined) throw new Error('One place that is empty already is needed as a model, and there is none');
    return d.start('clear_patches', `Empty ${plural(list.length, 'place', 'places')}`, who, async (job) => {
      const raws = await d.readAll([free, ...list], { job }), raw = raws.get(free); if (decodePatch(raw).blocks.some((b) => !b.empty)) throw new Error(`${app.label(free)} is called empty but holds effects: nothing was planned`);
      return { title: `Empty ${plural(list.length, 'place', 'places')}?`, text: 'These patches are removed from the pedal. A safety copy is saved first.', lines: list.map((i) => ({ place: app.label(i), text: d.name(i), note: 'becomes empty', warn: true })), warnings: [`${plural(list.length)} on the pedal will be removed.`], yes: `Empty ${plural(list.length, 'place', 'places')}`,
        go: (j, signal) => d.write(j, signal, list.map((i) => ({ i, raw })), { was: raws, why: 'Before emptying' }) };
    });
  },
  async load_patch_files(d, { paths }) {
    const link = d.link(), files = (await d.bridge.readFiles(paths)).map((f) => new File([f.data], f.name)), { items, refused } = await readPatchFiles(files.filter((f) => /\.(prst|zip)$/i.test(f.name)), link.profile);
    if (d.files.size + items.length > 1000) d.files.clear();
    return { files: items.map((x) => d.addFile(x)), left_out: [...refused, ...files.filter((f) => !/\.(prst|zip)$/i.test(f.name)).map((f) => `${f.name}: not a patch file`)] };
  },
  async install_patches(d, { files, places, replace = false }, who) {
    const link = d.writable(); d.saved(); const { app } = d; await app.names(); const { st } = app, ids = files ?? [...d.files.keys()], items = ids.map((id) => { const f = d.files.get(id); if (!f) throw new Error(`There is no loaded file ${id}. Use load_patch_files`); if (profileOf(f.raw) !== link.profile) throw new Error(`File ${id} is for another pedal`); return f; });
    if (!items.length) throw new Error('No file is loaded. Use load_patch_files first'); if (new Set(ids).size !== ids.length) throw new Error('A file is named twice');
    if (!places) throw new Error(`Where to? Ask the user for a range, single places, or both. Empty places in a row: ${freeRuns(st.names, app.isEmptyName).map((r) => (r.size === 1 ? `${app.label(r.start)} (1)` : `${app.label(r.start)}..${app.label(r.end)} (${r.size})`)).join(', ') || 'none'}`);
    const chosen = d.places(places).sort((a, b) => a - b), use = chosen.filter((i) => replace || d.empty(i)), full = chosen.length - use.length;
    if (use.length < items.length) throw new Error(`${items.length} files need ${items.length} places, but only ${use.length} of these can be used${full ? ` (${full} hold a patch; to replace them ask the user and set replace)` : ''}`);
    const at = use.slice(0, items.length), old = at.filter((i) => !d.empty(i));
    return d.start('install_patches', `Put ${plural(items.length)} on the pedal`, who, async () => { const known = [...st.names]; return { title: `Put ${plural(items.length)} on the pedal?`, text: 'The app checks every place first, saves a safety copy, writes each patch and reads it back.', lines: items.map((x, k) => ({ place: app.label(at[k]), text: `${x.name}${x.corrected ? ' (corrected volumes)' : ''}`, note: d.empty(at[k]) ? 'empty' : `replaces ${d.name(at[k])}`, warn: !d.empty(at[k]) })),
      warnings: [...(old.length ? [`${plural(old.length)} on the pedal will be replaced.`] : []), 'Patch files do not hold NAM models or IRs: a patch that uses some needs them in the same slots.'], yes: old.length ? `Write ${plural(items.length)}, replace ${old.length}` : `Write ${plural(items.length)}`,
      go: (job, signal) => d.write(job, signal, items.map((x, k) => ({ i: at[k], raw: x.raw })), { names: known, why: 'Before new patches' }) }; });
  },
  async restore_backup(d, { path, patches, settings = false }, who) {
    const link = d.writable(); d.saved(); if (!patches && !settings) throw new Error('Say which patches ("A01-1..A60-5" for all), or settings: true');
    const [f] = await d.bridge.readFiles([path]), b = await BackupLink.open(d.app.library(), f.data); b.checkFor(link.profile);
    const { app } = d, want = patches ? d.places(patches) : [], miss = want.filter((i) => !b.patches[i]), list = want.filter((i) => b.patches[i]);
    if (want.length && !list.length) throw new Error('The backup holds none of these patches'); if (settings && !Object.keys(b.pages).length) throw new Error('This backup holds no settings'); if (settings && link.demo) throw new Error('The demo cannot take the settings of a backup');
    return d.start('restore_backup', 'Restore from a backup', who, async (job) => {
      await app.names(); const raws = list.length ? await d.readAll(list, { job }) : new Map(), out = list.filter((i) => !samePatch(raws.get(i), b.patches[i]));
      if (!out.length && !settings) throw new Error('These patches are the same on the pedal already');
      return { title: `Restore ${[out.length && plural(out.length), settings && 'settings'].filter(Boolean).join(' and ')} from a backup?`, text: `${b.title}. Each patch goes back to its own place.${list.length > out.length ? ` ${plural(list.length - out.length)} are the same already and stay.` : ''}`, lines: [...out.map((i) => ({ place: app.label(i), text: decodePatch(b.patches[i]).name, note: d.empty(i) ? 'empty now' : `replaces ${d.name(i)}`, warn: !d.empty(i) })), ...(settings ? [{ text: 'Settings: inputs, outputs, EXP/CTRL jacks and Global EQ bands' }] : [])],
        warnings: [...(miss.length ? [`Not in this backup: ${plural(miss.length)}.`] : []), ...(settings ? ['Settings work for all patches, and the pedal keeps them at once.'] : [])], yes: 'Restore',
        go: async (j, signal) => {
          const r = out.length ? await d.write(j, signal, out.map((i) => ({ i, raw: b.patches[i] })), { was: raws, why: 'Before restore' }) : { text: '', undo: null };
          if (settings && !r.failed && !r.stopped) {
            let old = null; j.step(0, 1, 'Settings');
            try { old = await link.settingPages(); const x = await link.restoreSettings(b.pages); r.text = `${r.text} Settings: ${x.changed} changed${x.skipped ? `, ${x.skipped} skipped` : ''}.`.trim(); } catch (e) { r.failed = true; r.text = `${r.text} The settings could not all be restored: ${app.message(e).replace(/\.$/, '')}.`.trim(); } // the patches written before keep their way back
            app.st.pages = null; if (old) r.undo = { ...(r.undo ?? { link, kind: 'patches', before: new Map(), after: new Map() }), pages: old };
          }
          return r;
        } };
    });
  },
  async change_settings(d, { changes = [], eq_bands: bands = [] }, who) {
    const link = d.writable(), pr = link.profile, rows = new Map(settingRows(pr).map((x) => [x.id.toLowerCase(), x])); if (!changes.length && !bands.length) throw new Error('Give "changes" or "eq_bands"');
    const pages = await d.pages(), list = [], warnings = [], seen = new Set();
    for (const c of changes) {
      const x = rows.get(c.setting.trim().toLowerCase()); if (!x) throw new Error(`There is no setting "${c.setting}". Use the id from read_settings`);
      if (!mayWrite(x.row, pr)) throw new Error(`${x.id} can only be changed on the pedal`); if (seen.has(x.id)) throw new Error(`${x.id} is named twice`); seen.add(x.id);
      const from = rawValue(x.row, pages), to = settingValueOf(x.row, c.value); if (from === null) throw new Error(`${x.id} could not be read`);
      if (!['eq', 'eqout', 'eqvol'].includes(x.row.at)) settingMessage(x.row.page, x.row.at, to, pr.id); // throws when the pedal must not get this value
      if (from === to) continue; list.push({ id: x.id, row: x.row, from, to, show: [valueName(x.row, from), valueName(x.row, to)] });
      if (/^48V/.test(x.row.name) && to) warnings.push('48V sends power to the right input: only for a microphone that needs it. It can damage other devices.'); const w = settingWarning(x.row, to); if (w) warnings.push(`${x.row.name}: ${w}`);
    }
    if (bands.length) {
      const eq = decodeEq(pages[3]); if (!eq) throw new Error('The Global EQ could not be read');
      for (const b of bands) { const k = eq.bands.findIndex((y) => y.name.toLowerCase() === b.band.trim().toLowerCase()); if (k < 0) throw new Error(`There is no band "${b.band}". Bands: ${eq.bands.map((y) => y.name).join(', ')}`);
        for (const [part, off] of [['on', 0], ['freq', 1], ['q', 2], ['gain', 3]]) { if (b[part] === undefined) continue; if (part === 'gain' && eq.bands[k].gain === null) throw new Error(`${eq.bands[k].name} has no gain`); const field = EQ_FIRST[k] + off, from = eqField(pages[3], field), to = Math.fround(+b[part]), id = `Global EQ, ${eq.bands[k].name}, ${part}`; try { eqMessage(field, to); } catch { throw new Error(`${id} must be from ${EQ_LIMITS[part].join(' to ')}`); } if (seen.has(id)) throw new Error(`${id} is named twice`); seen.add(id); if (from !== to) list.push({ id, field, from, to, show: [from, to].map((v) => (part === 'on' ? (v >= 0.5 ? 'On' : 'Off') : String(+v.toFixed(3)))) }); } }
    }
    if (!list.length) throw new Error('Nothing would change: the settings are like this already');
    const many = plural(list.length, 'setting', 'settings');
    return d.start('change_settings', `Change ${many}`, who, async () => ({ title: `Change ${many}?`, text: 'Settings work for all patches, and the pedal keeps them at once.', lines: list.map((x) => ({ text: x.id, note: `${x.show[0]} → ${x.show[1]}` })), warnings, yes: `Change ${many}`, dirty: true, go: (job, signal) => d.writeSettings(job, signal, list) }));
  },
  async load_model_file(d, { path, slot, name }, who) {
    const link = d.writable(), [f] = await d.bridge.readFiles([path]), kind = /\.wav$/i.test(f.name) ? 'ir' : /\.namb?$/i.test(f.name) ? 'nam' : null; if (!kind) throw new Error('Only .nam, .namb and .wav files can go into a slot');
    const ready = kind === 'nam' ? prepareNam(f.data) : prepareIr(f.data), k = slot - 1, to = (name ?? slotName(f.name)).trim(), { st } = d.app, max = kind === 'nam' ? 30 : 50;
    if (k >= max) throw new Error(`There are ${max} slots for these files`); if (!to || !/^[\x20-\x7e]+$/.test(to)) throw new Error('The name needs plain letters, numbers or signs (no accents)');
    const where = KINDS[kind].slot(k), old = st.lists[kind]?.[k];
    return d.start('load_model_file', `Load a file into ${where}`, who, async () => ({ title: `Load "${to}" into ${where}?`, text: `${f.name}: ${ready.text}.`, lines: [{ text: `${where}: ${to}`, note: old ? `replaces ${old}` : 'empty', warn: Boolean(old) }], warnings: old ? [`"${old}" cannot be read back from the pedal: this cannot be undone. Patches that use ${where} play the new file at once.`] : [], yes: `Load into ${where}`, dirty: true,
      go: async (job) => { if ((st.lists[kind]?.[k] || '') !== (old || '')) throw new Error(`${where} changed since the plan was made`); st.lists[kind] = await link.uploadFile(kind, k, to, kind === 'nam' ? ready.namb : ready.samples, (x) => job.step(Math.round(x * 100), 100, 'percent sent')); d.app.render(); return { text: `${to} is in ${where}.` }; } }));
  },
  async put_back(d, { job: id }, who) { d.writable(); const old = d.jobs.find((x) => x.id === id); if (!old) throw new Error(`There is no job ${id}`); if (old.undo?.kind !== 'settings') d.saved(); d.backPlan(old); await d.app.names(); return d.start('put_back', `Put job ${id} back`, who, async () => { const p = d.backPlan(old); return { ...p, title: `${p.title}?` }; }); },
};
Desk.prototype.addFile = function addFile(x) { const id = ++this.fileCount; this.files.set(id, x); return { file: id, name: x.name, from: x.file }; };
