// Another name for a patch that is stored on the pedal. Only the name changes: the patch is read, written with the new name and read back.
import { h } from './dom.js';
import { decodePatch } from './stage.js';
import { PatchEditor } from './edit.js';

export const clean = (s) => s.replace(/[^\x20-\x7e]/g, '').trim();
/** The patch with another name and nothing else changed. */
export function renamed(raw, name) { const e = new PatchEditor(raw); e.name(clean(name)); return e.raw; }

/** app = { link, old (name in the list), home, label, lose (the open patch has changes that are not saved), isEmptyName, sheet, close, run, message, toast, after(index) } */
export function openRenamePatch(i, app) {
  const { link, old, label } = app, button = (text, onclick) => h('button', { type: 'button', onclick }, text);
  const name = h('input', { type: 'text', id: 'rename-name', value: old, maxLength: 16 }), note = h('p', { role: 'status' }), go = h('button', { type: 'submit', class: 'primary', id: 'rename-go' }, 'Rename');
  app.sheet(`Rename ${label}`, h('form', { onsubmit: async (ev) => {
    ev.preventDefault(); const to = clean(name.value);
    if (!to) { note.textContent = 'Give the patch a name first.'; return; }
    if (app.isEmptyName(to)) { note.textContent = 'The pedal uses this name for empty places. Choose another one.'; return; }
    if (to === old) { app.close(); return; }
    go.disabled = true; note.textContent = 'Writing the name…'; let err = '';
    await app.run('Renaming…', async () => {
      try {
        const raw = await link.readPatch(i), now = decodePatch(raw).name;
        if (now !== old) throw new Error(`${label} holds something else than the list says (${now}): nothing was written. Connect again and retry`);
        await link.restorePatch(i, renamed(raw, to));
      } catch (e) { err = app.message(e); }
      await app.after(app.home);
    });
    go.disabled = false; if (err) note.textContent = `Not renamed. ${err}`; else { app.close(); app.toast(`${label} is now ${to}.`); }
  } }, h('label', { class: 'field' }, h('span', {}, 'Name'), name), h('p', { class: 'quiet' }, 'Up to 16 characters. The sound does not change.'),
  app.lose && h('p', { class: 'ro-warn' }, 'Changes in the current patch that you did not save are lost.'), note, h('div', { class: 'buttons' }, button('Cancel', app.close), go)));
  name.focus(); name.select();
}
