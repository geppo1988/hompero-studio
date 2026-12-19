// Copy one scene into another: what differs, and the edits that make the target like the source.
// Pure functions: no DOM, no MIDI. A scene holds, per block, on / off and the knob values, plus patch volume, tempo and name.
// The effect in each place is the same in every scene, so it is never part of a copy.
// Only the parameters the effect library lists are compared and written (known ids only; see KB).

const SAME = 1e-4;

/**
 * What scene `to` would get from scene `from`.
 * paramsOf(code) -> [{id, ...}] (the library's list for that effect).
 * Returns { blocks: [{pos, block, power: [now, new] | null, values: [{param, now, new}]}], volume, tempo, name } where
 * volume / tempo / name are [now, new] or null when equal. Blocks with nothing to change are listed too (empty lists).
 */
export function sceneDiff(patch, from, to, paramsOf) {
  const blocks = patch.blocks.filter((b) => !b.empty).map((b) => {
    const power = b.on[from] !== b.on[to] ? [b.on[to], b.on[from]] : null;
    const values = (paramsOf(b.code) ?? []).flatMap((q) => {
      const a = b.values[to][q.id], v = b.values[from][q.id];
      return Math.abs(a - v) > SAME ? [{ param: q, now: a, new: v }] : [];
    });
    return { pos: b.pos, block: b, power, values };
  });
  const pair = (a, b) => (a !== b ? [a, b] : null);
  const s = patch.scenes;
  return { from, to, blocks, volume: pair(s[to].volume, s[from].volume), tempo: pair(s[to].tempo, s[from].tempo), name: pair(s[to].name, s[from].name) };
}

/** Number of single changes in a diff, with a choice: skip = Set of keys ('pos', 'pos:power', 'pos:id', 'volume', 'tempo', 'name' when picked). */
export function picked(diff, skip, { name = false } = {}) {
  const out = [];
  for (const d of diff.blocks) {
    if (skip.has(`${d.pos}`)) continue;
    if (d.power && !skip.has(`${d.pos}:power`)) out.push({ kind: 'power', pos: d.pos, on: d.power[1] });
    for (const v of d.values) if (!skip.has(`${d.pos}:${v.param.id}`)) out.push({ kind: 'param', pos: d.pos, id: v.param.id, v: v.new });
  }
  if (diff.volume && !skip.has('volume')) out.push({ kind: 'volume', v: diff.volume[1] });
  if (diff.tempo && !skip.has('tempo')) out.push({ kind: 'tempo', v: diff.tempo[1] });
  if (name && diff.name) out.push({ kind: 'name', v: diff.name[1] });
  return out;
}

/** Writes the changes into scene `to` with an editor (PatchEditor or LiveEditor, whose scene must be `to`). */
export function applyCopy(e, to, changes) {
  for (const c of changes) {
    if (c.kind === 'power') e.power([to], c.pos, c.on);
    else if (c.kind === 'param') e.param([to], c.pos, c.id, c.v);
    else if (c.kind === 'volume') e.volume([to], c.v);
    else if (c.kind === 'tempo') e.tempo([to], c.v);
    else if (c.kind === 'name') e.sceneName(to, c.v);
  }
}

/** Scenes other than `to` that a copy changed too: scenes that follow scene 1 for a value change when scene 1 does. */
export function alsoChanged(before, after, to) {
  const key = (p, n) => JSON.stringify([p.blocks.map((b) => [b.on[n], b.values[n]]), p.scenes[n].volume, p.scenes[n].tempo]);
  return before.scenes.map((_, n) => n).filter((n) => n !== to && key(before, n) !== key(after, n));
}
