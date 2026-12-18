// The "NAM & IR" screen: the 30 NAM slots and the 50 user IR slots of the pedal, each with its name and a Load button.
// A file can also be dropped on a slot. What happens with the file is up to the caller (onLoad).
import { h } from './dom.js';
import { NAM_SLOTS, IR_SLOTS } from './files.js';
import { noteOf } from './t3k.js';

export const KINDS = {
  nam: { title: 'NAM models', slot: (i) => `NAM ${i + 1}`, count: NAM_SLOTS, accept: '.nam,.namb',
    text: 'Neural Amp Modeler captures of real amps and pedals. The pedal plays NAM A2 models (.nam files marked A2 on TONE3000). A patch uses one with the NAM block, NAM Slot 1 to 30.' },
  ir: { title: 'User IRs', slot: (i) => `User IR ${i + 1}`, count: IR_SLOTS, accept: '.wav,audio/wav',
    text: 'Impulse responses of real cabinets as WAV files. Any sample rate and bit depth: the app turns them into what the pedal takes (44.1 kHz, 24 bit, the first 46 ms). A patch uses one with the IR block, User IR 1 to 50.' },
};

let kind = 'nam';

/** el: container; lists: {nam: [], ir: []}; canLoad: bool; onLoad(kind, slot, file); onLocked(); note: text when nothing is open;
 *  t3k: null or {onPick(kind, slot), signedIn, onSignOut} for the TONE3000 buttons. */
export function drawFiles(el, opts) {
  const { lists, canLoad, onLoad, onLocked, note, t3k } = opts;
  const k = KINDS[kind], names = lists[kind] ?? [];
  const used = names.filter(Boolean).length;
  const pick = (slot) => {
    if (!canLoad) { onLocked(); return; }
    const input = h('input', { type: 'file', accept: k.accept, hidden: true, onchange: () => { if (input.files[0]) onLoad(kind, slot, input.files[0]); input.remove(); } });
    document.body.append(input); input.click();
  };
  const by = (i, name) => { const n = name && noteOf(kind, i, name); return n && h('a', { class: 'slot-by', href: n.url, target: '_blank', rel: 'noopener', title: `${n.tone}${n.model && n.model !== n.tone ? `, ${n.model}` : ''} on TONE3000` }, `by ${n.by} · ${n.licence}`); };
  const row = (i) => {
    const name = names[i] ?? '';
    const li = h('li', { class: `slot${name ? '' : ' free'}` },
      h('b', { class: 'slot-no' }, String(i + 1)),
      h('span', { class: 'slot-name', title: name || 'Empty' }, name || 'Empty', by(i, name)),
      t3k && h('button', { type: 'button', class: 'slot-btn t3k', 'aria-label': `Load from TONE3000 into ${k.slot(i)}`, title: 'Pick a tone on TONE3000', onclick: () => (canLoad ? t3k.onPick(kind, i) : onLocked()) }, 'TONE3000'),
      h('button', { type: 'button', class: 'slot-btn', 'aria-label': `Load a file into ${k.slot(i)}`, onclick: () => pick(i) }, name ? 'Replace' : 'Load'));
    li.addEventListener('dragover', (e) => { if (canLoad && e.dataTransfer.types.includes('Files')) { e.preventDefault(); li.classList.add('drop'); } });
    li.addEventListener('dragleave', () => li.classList.remove('drop'));
    li.addEventListener('drop', (e) => { e.preventDefault(); li.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) onLoad(kind, i, f); });
    return li;
  };
  el.replaceChildren(
    h('div', { class: 'set-title' }, h('h2', {}, 'NAM models and IRs'),
      h('div', { class: 'keys', role: 'group', 'aria-label': 'Kind of file' }, ...Object.entries(KINDS).map(([key, x]) =>
        h('button', { type: 'button', 'aria-pressed': String(key === kind), onclick: () => { kind = key; drawFiles(el, opts); } }, x.title)))),
    h('div', { class: 'card files-head' },
      h('p', {}, k.text),
      h('p', { class: 'quiet' }, `${used} of ${k.count} slots used. Load or Replace puts a file into the slot; you can also drop a file on a slot. Patches that use the slot play the new file at once.`),
      note && h('p', { class: 'note' }, note),
      h('p', { class: 'quiet' }, t3k ? 'TONE3000 opens its own page in a window: sign in with your TONE3000 account, pick a tone, and its file comes straight into the slot.' : '',
        h('a', { class: 'link', href: 'https://www.tone3000.com/search', target: '_blank', rel: 'noopener' }, ' Browse TONE3000 ↗'),
        t3k?.signedIn && h('button', { type: 'button', class: 'linkish', onclick: t3k.onSignOut }, 'Sign out of TONE3000'))),
    h('ol', { class: 'slots' }, ...Array.from({ length: k.count }, (_v, i) => row(i))));
}
