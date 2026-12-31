// Several patch files onto the pedal at once. Empty places first: a place that holds a patch is only used if the user asks for it.
import { h } from './dom.js';
import { decodePatch } from './stage.js';
import { effect } from './library.js';
import { profileOf, completePatch } from './profile.js';
import { decodePrst } from './engine/prst.js';
import { readZip } from './engine/zip.js';
import { partialBackup } from './backup.js';
import { applyPlan, putBack } from './reorder.js';

/** .prst files, or a .zip that holds some -> {items: [{file, name, raw}], refused: [text]}. */
export async function readPatchFiles(files, profile) {
  const items = [], refused = [];
  const add = (file, bytes) => {
    try {
      const own = decodePrst(bytes), raw = completePatch(own) ?? own, pr = profileOf(raw);
      if (pr !== profile) throw new Error(pr ? `it is for an ${pr.name}` : 'it comes from another firmware or device');
      if (decodePatch(raw).blocks.some((b) => !b.empty && !effect(b.code))) throw new Error('it uses an effect this app does not know');
      items.push({ file: file.split('/').pop(), name: decodePatch(raw).name, raw });
    } catch (e) { refused.push(`${file}: ${e.message}`); }
  };
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!/\.zip$/i.test(f.name)) { add(f.name, bytes); continue; }
    try {
      const zip = await readZip(bytes), inside = [...zip].filter(([n]) => /\.prst$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n));
      if (zip.has('manifest.json')) throw new Error('this is a backup: use "Restore from a backup"');
      if (!inside.length) throw new Error('no .prst file inside');
      inside.forEach(([n, data]) => add(n, data));
    } catch (e) { refused.push(`${f.name}: ${e.message}`); }
  }
  items.sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
  return { items, refused };
}

/** The places from..to, as a selection: only the empty ones unless all are wanted. */
export function rangeOf(from, to, { names, onlyEmpty = true, isEmptyName }) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  return names.map((_n, i) => i).slice(a, b + 1).filter((i) => !onlyEmpty || isEmptyName(names[i]));
}
/** The selected places that count patches go into, from top to bottom. */
export const placesFor = (count, chosen) => [...chosen].sort((a, b) => a - b).slice(0, count);
/** Runs of empty places: [{start, end, size}]. */
export function freeRuns(names, isEmptyName) {
  const runs = [];
  names.forEach((n, i) => { if (!isEmptyName(n)) return; const last = runs.at(-1); if (last?.end === i - 1) { last.end = i; last.size++; } else runs.push({ start: i, end: i, size: 1 }); });
  return runs;
}
/** The list of names may be old: before anything is written, each place must still hold what the user was shown. */
export function checkPlaces(before, names, { label, isEmptyName }) {
  for (const [i, raw] of before) {
    const p = decodePatch(raw);
    if (isEmptyName(names[i]) ? p.blocks.some((b) => !b.empty) : p.name !== names[i]) throw new Error(`${label(i)} holds something else than the list says (${p.name}): nothing was written. Connect again and retry`);
  }
}

/** The dialog. app = { link, names, home, label, isEmptyName, sheet, close, run, message, after(index), signal(), stop(), end(), unsaved } */
export function openInstall(items, refused, app) {
  const { link, names, label, isEmptyName } = app, per = link.profile.perBank, plural = (n) => `${n} patch${n === 1 ? '' : 'es'}`;
  const button = (text, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, text);
  if (!items.length) { app.sheet('No patch to put on the pedal', h('p', {}, refused.join('; ')), h('div', { class: 'buttons' }, button('Close', app.close, 'primary'))); return; }
  const empty = names.filter(isEmptyName).length;
  const runs = freeRuns(names, isEmptyName), fits = runs.find((r) => r.size >= items.length);
  const chosen = new Set(fits ? rangeOf(fits.start, fits.start + items.length - 1, app) : []); // a proposal: the first run of empty places that is long enough
  let places = [], onlyEmpty = true, anchor = fits?.start ?? null;
  const save = h('input', { type: 'checkbox', checked: true }), list = h('div', { class: 'ro-plan', id: 'ins-list' }), note = h('div', { id: 'ins-note' }), go = h('button', { type: 'button', class: 'primary', id: 'ins-go', onclick: () => write() });
  // ---- first the places: a range, single places, or both together
  const pickPlace = (id, text) => h('select', { id, 'aria-label': text }, Array.from({ length: link.profile.banks }, (_v, b) => h('optgroup', { label: `Bank ${label(b * per).split('-')[0]}` }, Array.from({ length: per }, (_w, k) => b * per + k).map((i) => h('option', { value: String(i) }, `${label(i)} ${isEmptyName(names[i]) ? 'empty' : names[i]}`)))));
  const from = pickPlace('ins-from', 'First place of the range'), to = pickPlace('ins-to', 'Last place of the range');
  /** The range never ends before it starts: earlier places cannot be chosen as its end, and an end that is now too early moves to where the patches fit. */
  function follow() {
    const a = +from.value; [...to.options].forEach((o) => { o.disabled = +o.value < a; });
    if (+to.value < a) to.value = String(rangeOf(a, names.length - 1, { names, onlyEmpty, isEmptyName }).slice(0, items.length).at(-1) ?? a);
  }
  from.addEventListener('change', follow);
  const says = h('div', { id: 'ins-says', role: 'status' }), next = h('button', { type: 'button', class: 'primary', id: 'ins-next', onclick: () => second() }, 'Next'), ticks = h('div', { class: 'cal-list picks', id: 'ins-ticks' });
  const add = (list, on = true) => { list.forEach((i) => chosen[on ? 'add' : 'delete'](i)); };
  function choose() {
    const shown = names.map((_n, i) => i).filter((i) => !onlyEmpty || isEmptyName(names[i])), top = ticks.scrollTop;
    ticks.replaceChildren(...shown.map((i) => h('label', { class: 'pick' }, h('input', { type: 'checkbox', id: `ins-p${i}`, checked: chosen.has(i), onclick: (e) => {
      if (e.shiftKey && anchor !== null) add(rangeOf(anchor, i, { names, onlyEmpty, isEmptyName })); else add([i], e.target.checked);
      anchor = i; choose(); document.getElementById(`ins-p${i}`)?.focus({ preventScroll: true });
    } }), h('b', {}, label(i)), h('span', { class: isEmptyName(names[i]) ? 'none' : '' }, isEmptyName(names[i]) ? 'empty' : names[i])))); ticks.scrollTop = top;
    places = placesFor(items.length, chosen); const miss = items.length - chosen.size, old = places.filter((i) => !isEmptyName(names[i])).length, split = !miss && places.length > 1 && places.at(-1) - places[0] !== places.length - 1;
    says.replaceChildren(...[h('p', {}, h('b', {}, `${chosen.size} place${chosen.size === 1 ? '' : 's'} selected for ${plural(items.length)}.`), miss > 0 ? ` ${miss} more to select.` : miss < 0 ? ` Only the first ${items.length} are used: ${label(places[0])} to ${label(places.at(-1))}.` : ''),
      miss > 0 && onlyEmpty && empty < items.length && h('p', { class: 'ro-warn' }, `The pedal has only ${empty} empty place${empty === 1 ? '' : 's'}. Choose fewer files, or untick "Empty places only" to replace patches.`),
      split && h('p', { class: 'quiet' }, 'These places are not all next to each other.'),
      old > 0 && h('p', { class: 'ro-warn', role: 'alert' }, `${plural(old)} on the pedal would be replaced. The next step lists them.`)].filter(Boolean));
    next.disabled = miss > 0;
  }
  function first() {
    const runList = h('select', { id: 'ins-free', 'aria-label': 'Empty places in a row', onchange: () => { const r = runs[+runList.value]; if (runList.value && r) { from.value = String(r.start); to.value = String(r.end); follow(); } } }, h('option', { value: '' }, 'empty places in a row…'), runs.map((r, k) => h('option', { value: String(k) }, r.size === 1 ? `${label(r.start)}: 1 place` : `${label(r.start)} to ${label(r.end)}: ${r.size} places`)));
    const only = h('input', { type: 'checkbox', id: 'ins-only', checked: onlyEmpty, onchange: () => { onlyEmpty = only.checked; if (onlyEmpty) add([...chosen].filter((i) => !isEmptyName(names[i])), false); choose(); } });
    app.sheet(`Put ${plural(items.length)} on the pedal: where?`, h('p', { class: 'quiet' }, 'Select a range, single places, or both. Click a place to tick it, Shift+click for all up to there. The patches go into the selected places from top to bottom.'),
      h('div', { class: 'ins-where' }, h('b', {}, 'Range'), h('label', {}, 'from ', from), h('label', {}, 'to ', to), button('Select', () => { const list = rangeOf(+from.value, +to.value, { names, onlyEmpty, isEmptyName }); add(list); anchor = +from.value; choose(); document.getElementById(`ins-p${list[0]}`)?.scrollIntoView({ block: 'nearest' }); }), button('Select none', () => { chosen.clear(); anchor = null; choose(); }), runList),
      h('label', { class: 'pick' }, only, h('span', {}, 'Empty places only')), ticks, says,
      refused.length > 0 && h('p', { class: 'ro-warn' }, `Left out: ${refused.slice(0, 8).join('; ')}${refused.length > 8 ? `; and ${refused.length - 8} more` : ''}.`), h('div', { class: 'buttons' }, button('Cancel', app.close), next));
    choose(); if (places.length) { from.value = String(places[0]); to.value = String(places.at(-1)); } follow(); document.getElementById(`ins-p${places[0]}`)?.scrollIntoView({ block: 'nearest' });
  }
  const saveLine = h('label', { class: 'pick' }, save, h('span', {}, 'Save the patches that are replaced to a file first (Restore from a backup puts them back)'));
  function draw() {
    const old = places.filter((i) => !isEmptyName(names[i])), twin = new Map(names.map((n, i) => [n, i]).reverse());
    list.replaceChildren(...items.map((x, k) => { const i = places[k], used = !isEmptyName(names[i]);
      return h('div', { class: used ? 'taken' : '' }, h('b', {}, label(i)), h('span', {}, x.name || x.file), h('em', {}, used ? `replaces ${names[i]}` : twin.has(x.name) && !isEmptyName(x.name) ? `empty; same name in ${label(twin.get(x.name))}` : 'empty')); }));
    note.replaceChildren(...[
      old.length > 0 && h('p', { class: 'ro-warn', role: 'alert' }, `${plural(old.length)} on the pedal will be replaced. Check the list.`),
      app.unsaved && h('p', { class: 'ro-warn' }, 'Changes in the current patch that you did not save are lost.')].filter(Boolean));
    saveLine.hidden = !old.length;
    go.textContent = old.length ? `Write ${plural(items.length)}, replace ${old.length}` : `Write ${plural(items.length)}`;
  }
  async function write() {
    const target = [...places], old = target.some((i) => !isEmptyName(names[i])), by = new Map(target.map((i, k) => [i, items[k].raw])), { home } = app;
    const bar = h('progress', { max: 2 * target.length, value: 0 }), text = h('p', { role: 'status' }, 'Reading…');
    app.sheet('Writing patches…', text, bar, h('div', { class: 'buttons' }, button('Stop', app.stop)));
    const signal = app.signal(); let r = null, file = '';
    await app.run('Writing patches…', async () => {
      r = await applyPlan(target.map((i) => ({ to: i, from: i })), { signal, read: (i) => link.readPatch(i), write: (i) => link.restorePatch(i, by.get(i)),
        progress: (what, n, i) => { bar.value += 1; text.textContent = what === 'read' ? `Checking ${label(i)}…` : `${n} of ${target.length} written and checked: ${label(i)}`; },
        beforeWrite: async (before) => {
          checkPlaces(before, names, app);
          if (!old || !save.checked) return;
          const f = partialBackup([...before].filter(([i]) => !isEmptyName(names[i])).map(([index, raw]) => ({ index, raw })), { profile: link.profile, firmware: link.firmware, active: home, why: 'Before new patches' });
          const a = h('a', { href: URL.createObjectURL(f.blob), download: f.fileName }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); file = f.fileName;
        } });
      await app.after(home);
    });
    app.end();
    if (!r) return;
    const n = r.written.length, undo = async () => {
      let err = ''; app.sheet('Putting back…', h('p', { role: 'status' }, 'The places get their old patches again…'));
      await app.run('Putting back…', async () => { try { await putBack(r, { write: (i, raw) => link.restorePatch(i, raw) }); } catch (e) { err = app.message(e); } await app.after(home); });
      app.sheet(err ? 'Stopped' : 'Put back', h('p', {}, err ? `Stopped: ${err}` : `All ${n} places are as they were before, checked.`), h('div', { class: 'buttons' }, button('Close', app.close, 'primary')));
    };
    app.sheet(r.error ? 'Stopped' : 'Patches written', h('p', {}, `${n} of ${plural(target.length)} written and checked${n ? `: ${label(r.written[0])} to ${label(r.written.at(-1))}` : ''}.${r.error && r.error.message !== 'stopped' ? ` ${app.message(r.error)}` : ''}`),
      file && h('p', { class: 'quiet' }, `The patches that were there before: ${file}.`), n > 0 && h('p', { class: 'quiet' }, 'Patch files do not hold NAM models or IRs: a patch that uses some needs them in the same slots.'),
      h('div', { class: 'buttons' }, n > 0 && button('Put everything back', undo), button('Close', app.close, 'primary')));
  }
  function second() {
    draw();
    app.sheet(`Put ${plural(items.length)} on the pedal`, list, note, saveLine, h('p', { class: 'quiet' }, 'The app checks every place first, then writes each patch and reads it back.'), h('div', { class: 'buttons' }, button('Back', first), button('Cancel', app.close), go));
  }
  first();
}
