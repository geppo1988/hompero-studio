// "Select a device", as in the Sonicake CFW apps: a USB / Bluetooth switch and the devices found, Rescan and Cancel.
// USB: the Web MIDI ports (on Android the shim's MidiManager ports), paired by name; the Ampero comes first.
// Bluetooth: in the Windows app the scan results arrive here from main.js (window.hompero.bt) and the user picks a row;
// in a browser and on Android the browser / Android shows its own list, so this popup only has a button that opens it.
import { h } from './dom.js';
import { requestMidi } from './engine/device.js';
import { bleAvailable, connectBle, openBle, BLE_REQUEST } from './ble.js';

const AMPERO = /ampero|mp-?3\d0/i;

/** Pairs inputs and outputs by name: [{name, input, output}], the Ampero first. Exported for the tests. */
export function pairPorts(inputs, outputs) {
  const key = (n) => String(n ?? '').replace(/\b(in|out|input|output)\b|\s*\d+\s*$/gi, '').trim().toLowerCase();
  const rows = [];
  for (const input of inputs) rows.push({ name: input.name, input, output: outputs.find((o) => o.name === input.name) ?? outputs.find((o) => key(o.name) === key(input.name)) ?? null });
  for (const output of outputs) if (!rows.some((r) => r.output === output)) rows.push({ name: output.name, input: null, output });
  return rows.sort((a, b) => AMPERO.test(b.name) - AMPERO.test(a.name));
}

let dlg = null;
function dialog() {
  if (dlg) return dlg;
  dlg = h('dialog', { id: 'picker', 'aria-labelledby': 'picker-title' });
  document.body.append(dlg);
  return dlg;
}

/** What to tell the user when the chosen device took the connection but the link failed. Exported for the tests. */
export function failText(e, ports) {
  if (!/timeout|no answer/i.test(e?.message ?? '')) return e?.message ?? String(e);
  return ports?.bluetooth
    ? 'The pedal accepted the Bluetooth connection but does not answer the app. On the Ampero II Stage this does not work yet: the pedal wants something more over Bluetooth that we have not worked out. Use the USB cable for now.'
    : 'The pedal does not answer. Close the Hotone software (only one program can talk to the pedal), then switch the pedal off and on and press Rescan.';
}

/** Opens the popup. With open(ports) the popup connects itself and stays open on an error: it resolves with what open
 *  returned. Without it, it resolves with the ports ({input, output, name, bluetooth}). null = Cancel. */
export function pickDevice({ bt = false, open = null } = {}) {
  const d = dialog(), win = globalThis.hompero?.bt; // the Windows app's own Bluetooth list
  let kind = bt && bleAvailable() ? 'bt' : 'usb', done, scanning = 0;
  const result = new Promise((r) => { done = r; });
  const list = h('div', { class: 'picker-list', role: 'listbox', 'aria-label': 'Devices' }), note = h('p', { class: 'picker-note' });
  const tabs = h('div', { class: 'picker-tabs', role: 'group', 'aria-label': 'Connection' });
  const rescan = h('button', { type: 'button' }, 'Rescan'), cancel = h('button', { type: 'button' }, 'Cancel');
  const finish = (ports) => { win?.choose(''); win?.off(); d.close(); done(ports); };
  // connect from inside the popup: on an error the user sees why here and can pick again or press Rescan
  const take = async (ports) => {
    if (!open) { finish(ports); return; }
    const n = ++scanning;
    busy(`Connecting to ${ports.name ?? 'the pedal'}…`);
    try {
      const link = await open(ports);
      if (n !== scanning || !d.open) { link?.close?.(); return; }
      finish(link);
    } catch (e) {
      if (n !== scanning || !d.open) return;
      list.replaceChildren(h('p', { class: 'picker-empty picker-error' }, failText(e, ports)));
    }
  };
  const row = (title, sub, onPick, good = true, ampero = false) => h('button', { type: 'button', class: `picker-row${ampero ? ' ampero' : ''}`, disabled: !good, onclick: onPick },
    h('b', {}, title), h('small', {}, sub));
  const busy = (t) => list.replaceChildren(h('p', { class: 'picker-wait' }, h('i', { class: 'spin' }), t));

  async function usb() {
    const n = ++scanning; busy('Looking for USB MIDI devices…'); note.textContent = 'Connect the pedal with a USB cable and switch it on. Close the Hotone software first.';
    let access;
    try { access = await requestMidi(); } catch (e) { if (n === scanning) list.replaceChildren(h('p', { class: 'picker-empty' }, /permission|denied|allowed|security/i.test(e.message) ? 'MIDI access was refused. Allow MIDI (and SysEx) for this page in the browser, then press Rescan.' : e.message)); return; }
    if (n !== scanning) return;
    const rows = pairPorts([...access.inputs.values()], [...access.outputs.values()]);
    if (!rows.length) { list.replaceChildren(h('p', { class: 'picker-empty' }, 'No USB MIDI device found. Check the cable and that the pedal is on, then press Rescan.')); return; }
    list.replaceChildren(...rows.map((r) => row(r.name, r.input && r.output ? 'USB MIDI · in + out' : r.input ? 'USB MIDI · input only' : 'USB MIDI · output only',
      () => take({ input: r.input, output: r.output, name: r.name }), Boolean(r.input && r.output), AMPERO.test(r.name))));
  }

  async function bluetooth() {
    const n = ++scanning;
    note.textContent = 'On the pedal: Bluetooth > CONTROL on (it switches off at every power-up). Bluetooth is still being worked out: the Stage connects but does not answer yet. USB works.';
    if (!bleAvailable()) { list.replaceChildren(h('p', { class: 'picker-empty' }, 'Bluetooth is not available here. Use Chrome or Edge, or the Windows or Android app.')); return; }
    if (!win) { // the browser's or Android's own list
      list.replaceChildren(h('p', { class: 'picker-empty' }, globalThis.HomperoBle ? 'Android shows the Bluetooth pedals it finds.' : 'Your browser shows its own list of Bluetooth devices: choose your pedal there.'),
        h('button', { type: 'button', class: 'primary', onclick: async () => { let ports; try { ports = await connectBle(); } catch (e) { note.textContent = e.message; return; } take(ports); } }, 'Choose a Bluetooth device'));
      return;
    }
    // Windows app: Chromium scans, main.js forwards every list here, the row the user picks goes back to main.js
    busy('Looking for Bluetooth pedals…');
    win.choose(''); // ends a scan still open
    win.on((devices) => {
      if (n !== scanning) return;
      if (!devices.length) { busy('Looking for Bluetooth pedals…'); return; }
      list.replaceChildren(...devices.map((x) => row(x.name || 'Unnamed device', `Bluetooth MIDI · ${x.id}`, () => { busy(`Connecting to ${x.name || x.id}…`); win.choose(x.id); }, true, AMPERO.test(x.name))));
    });
    try {
      const device = await navigator.bluetooth.requestDevice(BLE_REQUEST); // needs the click that brought us here
      if (n !== scanning) return;
      await take(await openBle(device));
    } catch (e) {
      if (n !== scanning || !d.open) return;
      list.replaceChildren(h('p', { class: 'picker-empty' }, e.name === 'NotFoundError' ? 'No Bluetooth pedal found. Switch CONTROL on at the pedal, then press Rescan.' : e.message));
    }
  }

  const show = () => {
    tabs.replaceChildren(...[['usb', 'USB'], ['bt', 'Bluetooth']].filter(([k]) => k === 'usb' || bleAvailable())
      .map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => { kind = k; show(); } }, t)));
    if (kind === 'usb') { win?.choose(''); usb(); } else bluetooth();
  };
  rescan.onclick = show;
  cancel.onclick = () => { scanning++; finish(null); };
  d.onclose = () => { if (d.returnValue !== 'done') { scanning++; win?.choose(''); win?.off(); done(null); } };
  d.replaceChildren(h('h2', { id: 'picker-title' }, 'Select a device'), tabs, list, note, h('div', { class: 'buttons' }, rescan, cancel));
  d.returnValue = '';
  d.showModal();
  show();
  return result.then((p) => { d.returnValue = 'done'; return p; });
}
