// The agent's tools for making a patch: guide, draft, findings, file. Same rules as agent/desk.js, which calls them: drafts stay in the
// app. They reach the pedal only through install_patches, which waits for the user's OK.
import { decodePatch, sections } from '../stage.js';
import { PatchEditor } from '../edit.js';
import { applyChanges, usesScene } from '../agent/edits.js';
import { describePatch, patchDiff } from '../agent/read.js';
import { encodePrst } from '../engine/prst.js';
import { GUIDE, TOPICS } from './guide.js';
import { buildPatch } from './build.js';
import { inspect } from './check.js';

const models = new WeakMap(); // per connection: a patch without effects

/** What the files of Hotone's software hold: without the auto-off values of the pedals, when none is used. The opposite of completePatch. */
export function forFile(raw) {
  const p = decodePatch(raw), X = p.profile.ex, s = sections(raw); if (s.get(7).length !== X.FULL || p.exp.some((e) => e.targets.some((t) => t.autoOff && t.pos < 12))) return raw;
  const out = new Uint8Array(raw.length - X.FULL + X.AUTO), d = new DataView(out.buffer); let o = 0;
  for (const [tag, data] of s) { const b = tag === 7 ? data.subarray(0, X.AUTO) : data; d.setUint32(o, tag, true); d.setUint32(o + 4, b.length, true); out.set(b, o + 8); o += 8 + b.length; }
  return out;
}

/** A file number or a place -> {raw, name, title, file, index, roles}. */
async function pick(d, { file, patch }) {
  if ((file === undefined) === (patch === undefined)) throw new Error('Give either "file" (the number of a draft or a loaded file) or "patch" (a place)');
  if (file !== undefined) { const f = d.files.get(file); if (!f) throw new Error(`There is no file ${file}. Drafts come from make_patch, others from load_patch_files`); return { raw: f.raw, name: f.name, title: `file ${file}`, file, roles: f.roles ?? {} }; }
  const i = d.place(patch); d.link(); d.free(); if (d.empty(i)) throw new Error(`${d.app.label(i)} is empty`); d.saved();
  const raw = (await d.readAll([i], { text: `Reading ${d.app.label(i)}…` })).get(i), name = decodePatch(raw).name, draft = [...d.files.values()].findLast((f) => f.roles && f.name === name); // put on the pedal from a draft: the roles are known
  return { raw, name, title: d.app.label(i), index: i, roles: draft?.roles ?? {} };
}
const findings = (d, x) => { const list = inspect(x.raw, { lists: d.app.st.lists, roles: x.roles }); return list.length ? list : 'nothing to report'; };
/** The chain in one line per block: what it is and where it is on. */
const brief = (raw, lists) => describePatch(raw, { lists }).chain.map((b) => `${b.block} ${b.effect}${b.on === true ? '' : ` (on: ${Object.entries(b.on).filter(([, v]) => v).map(([k]) => k).join(', ') || 'never'})`}`);

/** Never touches the pedal. */
export const makeNow = {
  preset_guide(_d, { topic = 'workflow' }) {
    return { topic, text: GUIDE[topic], other_topics: TOPICS.filter((t) => t !== topic) };
  },
};
export const makeTools = {
  async make_patch(d, plan) {
    const link = d.link(), { app } = d; d.free();
    if (!models.has(link)) {
      const i = app.st.names.findLastIndex((n) => app.isEmptyName(n)); if (i < 0) throw new Error('One empty place on the pedal is needed, as a model, and there is none. Ask the user which place can be emptied');
      d.saved(); const raw = (await d.readAll([i], { text: 'Reading an empty place…' })).get(i); if (decodePatch(raw).blocks.some((b) => !b.empty)) throw new Error(`${app.label(i)} is called empty but holds effects`); models.set(link, raw);
    }
    const { raw, roles } = buildPatch(models.get(link), plan), x = { file: `${plan.name}.prst`, name: decodePatch(raw).name, raw, roles, draft: true }, { file } = d.addFile(x);
    return { file, name: x.name, findings: findings(d, x), chain: brief(raw, app.st.lists), next: 'Only a draft in the app. Correct it with edit_patch_file, then install_patches. The user has not heard it.' };
  },
  async edit_patch_file(d, { file, scenes, changes }) {
    d.link(); const f = d.files.get(file); if (!f) throw new Error(`There is no file ${file}`);
    if (!scenes && changes.some((c) => c.op === 'rename_scene')) throw new Error('rename_scene needs "scenes" with one scene');
    const at = [...new Set((scenes ?? [1]).map((n) => n - 1))].sort((a, b) => a - b), e = new PatchEditor(f.raw), N = decodePatch(f.raw).scenes.length; if (at.some((n) => n >= N)) throw new Error(`There are ${N} scenes`);
    applyChanges(e, changes, at); const x = { ...f, raw: e.raw, name: decodePatch(e.raw).name, draft: true }, changed = patchDiff(f.raw, e.raw, d.app.st.lists);
    // a draft keeps its number; a file of the user stays as it was, and the change gets a new number
    const id = f.draft ? (d.files.set(file, x), file) : d.addFile(x).file;
    return { file: id, changed, ...(usesScene(changes) && !scenes ? { note: 'Values went into scene 1 and the scenes that follow it.' } : {}), findings: findings(d, x) };
  },
  async check_patch(d, a) { const x = await pick(d, a); return { patch: x.title, name: x.name, findings: findings(d, x), ...(a.details ? { content: describePatch(x.raw, { lists: d.app.st.lists }) } : {}), note: 'This only looks at how the patch is built: it says nothing about its loudness or its sound' }; },

  async save_patch_file(d, a) {
    const x = await pick(d, a), to = await d.bridge.save('file', `${x.name}.prst`, encodePrst(forFile(x.raw)));
    return { saved: to, name: x.name, note: 'Patch files do not hold NAM models, IRs or Sound Clones.' };
  },
};
