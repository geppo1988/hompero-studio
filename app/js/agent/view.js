// Agent access on the screen: the page that switches it on, the bar while it is on, and the window that asks before anything is written.
import { h } from '../dom.js';
import { Desk } from './desk.js';
import { TOOLS, INSTRUCTIONS, LEVELS } from './tools.js';

const KEY = 'hompero.agent.level', $ = (id) => document.getElementById(id);
const LEVEL_TEXT = { read: ['Read only', 'Looks at patches, effects and settings, and can save a backup on this computer. Changes nothing.'],
  live: ['Live changes', 'Also changes the patch that plays: you hear it at once. Nothing is stored; opening another patch drops it.'],
  write: ['Write, with your OK', 'Also stores on the pedal: patches, whole batches, settings. Every single plan waits here until you press the button.'] };
const button = (text, onclick, cls = '', more = {}) => h('button', { type: 'button', class: cls, onclick, ...more }, text);
const clock = (d) => d.toTimeString().slice(0, 5);

/** app: see startAgent in app.js. Returns {draw(el)} for the "agent" screen, or null outside the desktop app. */
export function agentView(app) {
  const raw = window.hompero?.agent; if (!raw) return null;
  // Electron puts "Error invoking remote method …" in front of every error: only the words after it are for people
  const bridge = Object.fromEntries(Object.entries(raw).map(([k, f]) => [k, k.startsWith('on') ? f : async (...a) => { try { return await f(...a); } catch (e) { throw new Error(e.message.replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')); } }]));
  const desk = new Desk(app, bridge), bar = $('agent-bar'), ask = $('agent-ask'), off = new Map(); let info = null, busy = false, error = '', shownJob = null, later = false, timer = null, armed = 0;
  try { const l = localStorage.getItem(KEY); if (LEVELS.includes(l)) desk.level = l; } catch { /* blocked: read only */ }

  bridge.onCall(async ({ id, name, args, client }) => {
    const gone = new AbortController(); off.set(id, gone);
    const r = await desk.call(name, args, client, gone.signal); off.delete(id); bridge.result(id, r);
  });
  bridge.onCancel((id) => off.get(id)?.abort());

  async function turn(on) {
    if (busy) return; busy = true; error = '';
    try { if (on) { await bridge.start({ tools: TOOLS, instructions: INSTRUCTIONS }); desk.setOn(true); } else { desk.setOn(false); await bridge.stop(); } } catch (e) { error = /EADDRINUSE/.test(e.message) ? 'The address is in use: is Hompero Studio open twice?' : e.message; desk.setOn(false); }
    busy = false; info = await bridge.info(); redraw();
  }

  // ---- the bar: there as long as access is on
  function drawBar() {
    bar.hidden = !desk.on; document.body.classList.toggle('agent-on', desk.on); if (!desk.on) return;
    const j = desk.active, last = desk.log.at(-1);
    bar.replaceChildren(...[h('i', { class: j ? 'on work' : 'on' }), h('b', {}, 'Agent access'), h('span', { class: 'agent-level' }, LEVEL_TEXT[desk.level][0]),
      h('span', { class: 'agent-last', role: 'status' }, j?.state === 'waiting' ? `${j.who} waits for your OK: ${j.title}` : j ? `${j.who}: ${j.title}${j.of ? ` (${j.at} of ${j.of})` : ''}` : last ? `${last.who ? `${last.who}: ` : ''}${last.text}` : 'No agent has called yet'),
      j?.state === 'waiting' && button('Look at the request', () => { later = false; drawAsk(); }, 'primary', { id: 'agent-look' }), j && j.state !== 'waiting' && button('Stop', () => desk.stop(), '', { id: 'agent-stop' }),
      app.st.tab !== 'agent' && button('Show', () => app.go('agent')), button('Turn off', () => turn(false), '', { id: 'agent-off' })].filter(Boolean));
  }

  // ---- the window: a plan and its two buttons, then the progress, then the result
  const close = () => { if (ask.open) ask.close(); };
  ask.addEventListener('cancel', (e) => { e.preventDefault(); const j = desk.active; if (j?.state === 'waiting') later = true; if (!j || j.state === 'waiting') close(); drawBar(); });
  const fill = (title, ...body) => { ask.replaceChildren(h('h2', { id: 'agent-ask-title' }, title), ...body.filter(Boolean)); if (!ask.open) ask.showModal(); };
  function drawAsk() {
    clearTimeout(timer); const j = desk.active;
    if (!j) {
      const d = shownJob; shownJob = null; if (!d) return;
      if (!d.answered) { close(); return; } // refused, taken back, or only read: the bar and the log say it
      fill(d.state === 'done' ? 'Done' : d.state === 'stopped' ? 'Stopped' : 'Not finished', h('p', {}, d.text), d.data?.safety_copy && h('p', { class: 'quiet' }, 'The patches as they were before are kept in the app\'s folder "Agent safety copies".'),
        h('div', { class: 'buttons' }, d.undo && button('Put everything back', () => back(d), '', { id: 'agent-back' }), button('Close', close, 'primary', { id: 'agent-close' }))); $('agent-close').focus(); return;
    }
    if (j !== shownJob) { shownJob = j; later = false; }
    if (j.state === 'waiting') {
      if (later) return;
      const p = j.plan, no = button('Refuse', () => { desk.refuse(j); }, '', { id: 'agent-no' }), yes = button(p.yes, () => { const why = desk.approve(j); if (why) { note.textContent = why; note.hidden = false; } else j.answered = true; }, 'primary', { id: 'agent-yes', disabled: true }), note = h('p', { class: 'ro-warn', role: 'alert', hidden: true });
      fill(p.title, h('p', { class: 'agent-who' }, h('b', {}, j.who), ' asks for this. Nothing is written before you press the button.'), h('p', {}, p.text),
        p.lines.length > 0 && h('div', { class: 'ro-plan agent-plan', tabindex: 0 }, p.lines.map((l) => (l.more ? h('p', {}, l.text) : h('div', { class: `${l.warn ? 'taken' : ''}${l.place ? '' : ' wide'}` }, l.place && h('b', {}, l.place), h('span', {}, l.text), h('em', {}, l.note ?? ''))))),
        ...p.warnings.map((w) => h('p', { class: 'ro-warn' }, w)), note, h('div', { class: 'buttons' }, button('Decide later', () => { later = true; close(); drawBar(); }, '', { id: 'agent-later' }), no, yes));
      no.focus(); clearTimeout(armed); armed = setTimeout(() => { yes.disabled = false; }, 1000); return; // a key pressed for something else must not say yes
    }
    if (j.plan?.quiet && j.state === 'running') { close(); return; } // its own screen shows the progress
    const show = () => { fill(j.state === 'reading' ? `${j.title}: reading…` : `${j.title}…`, h('p', { id: 'agent-now', role: 'status' }, j.now ?? 'One moment…'), h('progress', { id: 'agent-progress', max: j.of || 1, value: j.at }), h('p', { class: 'quiet' }, 'Do not touch the pedal until the end.'), h('div', { class: 'buttons' }, button('Stop', (e) => { e.target.disabled = true; desk.stop(); }, '', { id: 'agent-halt' }))); };
    if (ask.open) show(); else timer = setTimeout(() => { if (desk.active === j && j.state !== 'waiting' && !(j.plan?.quiet && j.state === 'running')) show(); }, 500); // short reading: no flicker
  }
  async function back(d) { try { close(); const r = desk.putBack(d); desk.jobs.at(-1).answered = true; await r; } catch (e) { fill('Not possible now', h('p', {}, app.message(e)), h('div', { class: 'buttons' }, button('Close', close, 'primary'))); } }

  // ---- the page
  function draw(el) {
    if (!info) { bridge.info().then((x) => { info = x; redraw(); }); return; }
    const url = `http://127.0.0.1:${info.port}/mcp`, code = (id, text) => h('div', { class: 'agent-code' }, h('code', { id }, text), button('Copy', async () => { await bridge.copy(text); app.toast('Copied.'); }));
    const open = [...el.querySelectorAll('details[open]')].map((d) => d.id);
    const claude = `claude mcp add --transport http hompero ${url} --header "Authorization: Bearer ${info.key}"`, codex = `[mcp_servers.hompero]\nurl = "${url}"\nhttp_headers = { "Authorization" = "Bearer ${info.key}" }`;
    const undoable = desk.jobs.filter((j) => j.undo && j.undo.link === app.st.link).reverse(), detail = (id, title, ...body) => h('details', { id, open: open.includes(id) }, h('summary', {}, title), ...body);
    el.replaceChildren(...[
      h('div', { class: 'set-title' }, h('h2', {}, 'Agent access ', h('span', { class: 'adv-tag' }, 'Advanced')), button('Back to the patches', () => app.go('chain'))),
      h('div', { class: 'card adv-card' }, h('p', {}, 'Lets an AI agent on this computer, such as Claude or Codex, use this app with you: find sounds, build a patch for a song, change the patch that plays, change or rename whole batches. It uses the same functions as the buttons, and you see everything it does.'),
        h('div', { class: 'agent-switch' }, button(desk.on ? 'Turn off' : 'Turn on', () => turn(!desk.on), desk.on ? '' : 'primary', { id: 'agent-turn', disabled: busy }), h('b', {}, desk.on ? 'On' : 'Off'), h('span', { class: 'quiet' }, desk.on ? 'It goes off when you close the app.' : 'Off each time the app starts.')), error && h('p', { class: 'note', role: 'alert' }, error)),
      h('div', { class: 'card adv-card' }, h('h3', {}, 'What it may do'), h('div', { class: 'agent-levels', role: 'radiogroup', 'aria-label': 'What it may do' }, LEVELS.map((l) => h('label', { class: desk.level === l ? 'now' : '' }, h('input', { type: 'radio', name: 'agent-level', value: l, checked: desk.level === l, onchange: () => { desk.setLevel(l); try { localStorage.setItem(KEY, l); } catch { /* only until the app closes */ } redraw(); $('agent').querySelector(`[value=${l}]`)?.focus(); } }), h('span', {}, h('b', {}, LEVEL_TEXT[l][0]), h('small', {}, LEVEL_TEXT[l][1]))))),
        h('p', { class: 'quiet' }, 'Never possible for an agent: firmware, factory reset, raw commands. Before each write the app saves a safety copy of the patches concerned; most jobs can be put back below. An agent cannot hear the pedal: keep an eye on the volume.')),
      h('div', { class: 'card adv-card' }, h('h3', {}, 'Connect an agent'),
        h('p', { class: 'quiet' }, 'Do this once. The agent reads patch names and settings and sends them to its own service, as with everything you show it.'),
        detail('agent-desktop', 'Claude (desktop app)', h('p', {}, 'Claude opens and asks if it should install the extension "Hompero Studio". Then turn access on here and ask Claude for something, for example "Which patch is open on my pedal?".'), h('div', { class: 'buttons left' }, button('Install in Claude', async () => { const why = await bridge.installExtension(); app.toast(why ? 'No app opened it. The file is shown in its folder: open Claude, Settings > Extensions, and drop it there.' : 'Go on in Claude.'); }, 'primary', { id: 'agent-install' }))),
        detail('agent-claude-code', 'Claude Code', h('p', {}, 'Paste this into a terminal:'), code('agent-cc', claude)),
        detail('agent-codex', 'Codex and ChatGPT (desktop)', h('p', {}, 'Add this to the file ~/.codex/config.toml, then start the app again:'), code('agent-cx', codex)),
        detail('agent-other', 'Another agent', h('p', {}, 'Any program that speaks MCP over HTTP, on this computer. Address:'), code('agent-url', url), h('p', {}, 'Header:'), code('agent-key', `Authorization: Bearer ${info.key}`)),
        h('div', { class: 'agent-switch' }, button('New key', async () => { if (!(await app.ask('Make a new key?', 'Agents that you connected with a command or a file stop working until you give them the new key. The extension for Claude finds it by itself.', 'New key'))) return; info.key = await bridge.newKey(); redraw(); app.toast('New key made.'); }, '', { id: 'agent-newkey' }), h('span', { class: 'quiet' }, 'The key opens this access to programs on this computer only. Do not share it.'))),
      h('div', { class: 'card adv-card' }, h('h3', {}, 'What happened'), undoable.length > 0 && h('div', { class: 'agent-undo' }, undoable.map((j) => h('div', {}, h('span', {}, `${clock(j.ended)}  ${j.title.replace(/\?$/, '')}`), button('Put back', () => back(j), '', { disabled: Boolean(desk.active) })))),
        h('pre', { class: 'adv-log', id: 'agent-log' }, desk.log.map((x) => `${clock(x.at)}  ${x.who ? `${x.who}: ` : ''}${x.text}`).join('\n') || 'Nothing yet.'), h('div', { class: 'buttons left' }, button('Show the safety copies', () => bridge.showFolder('copy')), button('Show files made for you', () => bridge.showFolder('file'))))]);
    const log = $('agent-log'); log.scrollTop = log.scrollHeight;
  }
  const redraw = () => { drawBar(); if (app.st.tab === 'agent') draw($('agent')); };
  let awake = false; const stayAwake = () => { const now = ['reading', 'running'].includes(desk.active?.state); if (now !== awake) { awake = now; bridge.awake(now); } }; // a long job goes on behind other windows
  desk.addEventListener('change', () => { stayAwake(); redraw(); drawAsk(); });
  desk.addEventListener('step', () => { const j = desk.active, p = $('agent-progress'); drawBar(); if (j && p && ask.open) { p.max = j.of || 1; p.value = j.at; $('agent-now').textContent = j.now; } });
  return { draw, desk, look: () => { desk.look(); drawBar(); } };
}
