// The chain drawing: two rows of six blocks with the same geometry as the pedal. Wires are neutral, colour belongs to the blocks.
import { analyseRouting, ioCaption, posName } from './stage.js';
import { categoryName } from './library.js';
import { svg } from './dom.js';

// The LED colours of the pedal (manual, FS settings)
const COLOURS = { DYN: '#35d0e6', EQ: '#35d0e6', FREQ: '#5a96ff', AMP: '#5a96ff', WAH: '#b184ff', VOL: '#b184ff', DRV: '#ff5d6c', DLY: '#ff5d6c',
  IR: '#e9ecf2', NAM: '#e9ecf2', 'PRE AMP': '#4bd982', MOD: '#4bd982', CAB: '#ffc23d', RVB: '#ffc23d', CLONE: '#ffc23d', 'FX SND': '#ff9440', 'FX RTN': '#ff9440', 'FX LOOP': '#ff9440' };
export const colourOf = (category) => COLOURS[categoryName(category)] ?? '#a9aeb6';
export const iconOf = (category) => svg('svg', { viewBox: '0 0 24 24', class: 'fx-icon', 'aria-hidden': 'true' }, svg('path', { d: ICON[categoryName(category)] ?? ICON.DYN }));
const SHORT = { 'PRE AMP': 'PRE', 'FX LOOP': 'LOOP', 'FX SND': 'SND', 'FX RTN': 'RTN' };

// 24 x 24 line icons
const ICON = {
  DYN: 'M4 20V4M4 20H20M6 18L13 11L20 8', FREQ: 'M3 12C5 4 8 4 10 12S15 20 17 12S20 6 21 8', WAH: 'M4 19H20M5 15L19 8V12L5 19Z', DRV: 'M3 15H6C7 6 9 6 11 6H13C14 6 14 18 16 18H18C20 18 20 15 21 12',
  AMP: 'M3 6H21V19H3ZM3 11H21M6 8.5H6.1M9 8.5H9.1M12 8.5H12.1', 'PRE AMP': 'M3 8H21V16H3ZM7 12H7.1M12 12H12.1M17 12H17.1', CAB: 'M4 4H20V20H4ZM7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M12 12h.1',
  IR: 'M3 12H5L7 4L9 20L11 8L13 15L15 10L17 13L19 12H21', EQ: 'M6 4V20M12 4V20M18 4V20M4 14H8M10 8H14M16 16H20', MOD: 'M3 9C6 3 9 3 12 9S18 15 21 9M3 15C6 9 9 9 12 15S18 21 21 15', DLY: 'M5 4V20M10 7V17M15 9V15M20 11V13',
  RVB: 'M4 12H4.1M8 8C10 10 10 14 8 16M12 6C15 9 15 15 12 18M16 4C20 8 20 16 16 20', VOL: 'M4 18L20 18L20 6Z', CLONE: 'M4 4H15V15H4ZM9 9H20V20H9Z', NAM: 'M5 7L12 12L19 7M5 17L12 12L19 17M5 7V17M19 7V17',
  'FX SND': 'M4 12H18M13 7L18 12L13 17', 'FX RTN': 'M20 12H6M11 7L6 12L11 17', 'FX LOOP': 'M6 8H17L14 5M18 16H7L10 19',
};

/**
 * opts: {scene, selected, linked: Set of positions, flagged: Set of positions, compact, nameOf(block), onSelect(key), onMove(from, to) or null}
 * key = 'block:3' | 'split' | 'mix' | 'in:0' | 'out:1'.
 */
export function drawChain(patch, { scene, selected, linked, flagged, compact, nameOf, onSelect, onMove, onMenu }) {
  const r = patch.routing, info = analyseRouting(r);
  const g = compact ? { cw: 46, bs: 37, hex: 16, edge: 30, pad: 8, under: 33, low: 29 } : { cw: 122, bs: 64, hex: 27, edge: 60, pad: 10, under: 54, low: 48 };
  const { cw, bs, hex, edge } = g, yA = g.pad + bs / 2, yM = yA + bs / 2 + g.under, yB = yM + (compact ? 10 : 14) + bs / 2, W = edge * 2 + cw * 7, H = yB + bs / 2 + g.low;
  const x = (col) => edge + cw * col, gap = (k) => x(k) + cw / 2; // column 0 = input, 1-6 = blocks, 7 = output; gap k = node before position k
  const lx = compact ? 5 : 14, root = svg('svg', { viewBox: `0 0 ${compact ? W - 10 : W} ${H}`, class: `chain${compact ? ' compact' : ''}`, role: 'group', 'aria-label': 'Signal chain' });
  const serial = r.serial, sp = serial ? null : r.split, mx = r.mix, R = compact ? 7 : 12;
  const wire = (d, used) => { root.append(svg('path', { d, class: `wire${used ? '' : ' unused'}` })); if (used) root.append(svg('path', { d, class: 'flow' })); };
  const text = (px, py, cls, t) => svg('text', { x: px, y: py, class: cls, 'text-anchor': 'middle' }, t);

  // a path with rounded corners through the given points
  const route = (...p) => p.map(([px, py], i) => {
    if (!i) return `M${px} ${py}`;
    if (i === p.length - 1) return `L${px} ${py}`;
    const [ax, ay] = p[i - 1], [bx, by] = p[i + 1];
    const cut = (ux, uy) => { const d = Math.hypot(ux - px, uy - py), k = Math.min(R, d / 2) / (d || 1); return `${px + (ux - px) * k} ${py + (uy - py) * k}`; };
    return `L${cut(ax, ay)}Q${px} ${py} ${cut(bx, by)}`;
  }).join('');

  const usedA = info.paths.some((p) => p.pos.includes(0));
  if (serial) wire(route([x(0), yA], [x(7), yA], [x(7), yM], [x(0), yM], [x(0), yB], [x(7), yB]), usedA);
  else {
    const from = gap(sp ?? 0), to = gap(mx ?? 6);
    const start = sp === null ? [[x(0), yB]] : [[from, yA], [from, yM], [x(0), yM], [x(0), yB]];
    const end = mx === null ? [[x(7), yB]] : [[x(7), yB], [x(7), yM], [to, yM], [to, yA]];
    wire(route(...start, ...end), info.usedB);
    wire(`M${x(0)} ${yA}H${x(7)}`, usedA);
  }
  root.append(text(lx, yA + 5, 'row', 'A'), text(lx, yB + 5, `row${info.usedB ? '' : ' faint'}`, 'B'));

  const hit = (key, label, cls, ...kids) => {
    const e = svg('g', { class: `${cls}${selected === key ? ' sel' : ''}`, tabindex: 0, role: 'button', 'aria-label': label, 'aria-pressed': selected === key, 'data-key': key }, ...kids);
    e.addEventListener('click', () => onSelect(key));
    if (onMenu) e.addEventListener('contextmenu', (ev) => { ev.preventDefault(); onMenu(key, ev); }); // right click: a small menu
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(key); } });
    root.append(e);
    return e;
  };
  const flag = (cx, cy, bad) => { const q = compact ? 6.5 : 9; return [svg('circle', { cx, cy, r: q, class: `flag${bad ? ' bad' : ''}` }), text(cx, cy + q * 0.52, 'flag-mark', '!')]; };

  const terminal = (io, y) => {
    const cx = x(io.out ? 7 : 0), h = hex * 0.87, none = io.source === (io.out ? 3 : 6), usb = !io.out && io.source >= 2 && io.source <= 4;
    const pts = (w) => [[-w, 0], [-w / 2, -w * 0.87], [w / 2, -w * 0.87], [w, 0], [w / 2, w * 0.87], [-w / 2, w * 0.87]].map(([a, b]) => `${cx + a},${y + b}`).join(' ');
    hit(`${io.out ? 'out' : 'in'}:${io.chain}`, `${io.out ? 'Output' : 'Input'} of chain ${io.chain ? 'B' : 'A'}: ${ioCaption(io)}`, `io${none ? ' unused' : ''}`,
      svg('polygon', { points: pts(hex + 5), class: 'ring' }), svg('polygon', { points: pts(hex), class: 'shape' }), text(cx, y + (compact ? 3.5 : 4.5), 'io-name', io.out ? 'OUT' : 'IN'),
      ...(none ? [] : [text(cx, y + h + (compact ? 12 : 18), 'cap', ioCaption(io))]), ...(usb ? flag(cx + hex * 0.8, y - hex * 0.7, true) : []));
  };
  terminal(r.in[0], yA);
  if (!serial) terminal(r.out[0], yA);
  if (sp === null && !serial) terminal(r.in[1], yB);
  if (mx === null) terminal(r.out[1], yB);

  for (const b of patch.blocks) {
    const cx = x((b.pos % 6) + 1), cy = b.pos < 6 ? yA : yB, l = cx - bs / 2, t = cy - bs / 2, bottom = t + bs, unused = !info.paths.some((p) => p.pos.includes(b.pos));
    const area = svg('rect', { x: cx - cw / 2, y: t - 6, width: cw, height: bs + g.under, class: 'area' });
    if (b.empty) {
      hit(`block:${b.pos}`, `${posName(b.pos)}, empty`, `block empty${unused ? ' unused' : ''}`, area, svg('circle', { cx, cy, r: compact ? 7 : 10, class: 'ring' }), svg('circle', { cx, cy, r: compact ? 3 : 4.5, class: 'spot' }));
      continue;
    }
    const cat = categoryName(b.category), name = nameOf(b), on = b.on[scene], k = (compact ? 21 : 32) / 24, rr = compact ? 7 : 10, step = compact ? 6.5 : 10, rg = compact ? 3.5 : 5;
    const kids = [area, svg('rect', { x: l - rg, y: t - rg, width: bs + 2 * rg, height: bs + 2 * rg, rx: rr + rg - 1, class: 'ring' }), svg('rect', { x: l, y: t, width: bs, height: bs, rx: rr, class: 'box' }), svg('rect', { x: l + 1.5, y: t + 1.5, width: bs - 3, height: bs * 0.46, rx: rr - 1, class: 'gloss' }),
      svg('path', { d: ICON[cat] ?? ICON.DYN, class: 'icon', transform: `translate(${cx - 12 * k} ${cy - 12 * k}) scale(${k})` })];
    b.on.forEach((v, i) => kids.push(svg('circle', { cx: cx + (i - 2) * step, cy: bottom + (compact ? 10 : 13), r: compact ? 2 : 3, class: `sdot${v ? ' on' : ''}${i === scene ? ' now' : ''}` })));
    if (compact) kids.push(text(cx, bottom + 24, 'name', SHORT[cat] ?? cat));
    else wrap(name).forEach((line, i) => kids.push(text(cx, bottom + 30 + 14 * i, 'name', line)));
    if (flagged?.has(b.pos)) kids.push(...flag(l + bs - 2, t + 2));
    hit(`block:${b.pos}`, `${posName(b.pos)} ${cat} ${name}, ${on ? 'on' : 'off'}`, `block ${on ? 'on' : 'off'}${unused ? ' unused' : ''}${linked?.has(b.pos) ? ' linked' : ''}`, ...kids)
      .style.setProperty('--c', colourOf(b.category));
  }

  if (onMove) dragBlocks(root, patch, { x, cw, yA, yB, onMove });
  const node = (key, k, label) => hit(key, `${label} node`, 'node', svg('circle', { cx: gap(k), cy: yA, r: compact ? 12 : 20, class: 'area' }), svg('circle', { cx: gap(k), cy: yA, r: compact ? 9 : 14, class: 'ring' }),
    svg('circle', { cx: gap(k), cy: yA, r: compact ? 4.5 : 8, class: 'shape' }), ...(compact ? [] : [text(gap(k), yA - 18, 'cap', label)]));
  if (sp !== null) node('split', sp, 'Split');
  if (mx !== null) node('mix', mx, 'Mix');
  return root;
}

/** A block dragged onto another place changes places with what is there. */
function dragBlocks(root, patch, { x, cw, yA, yB, onMove }) {
  for (const g of root.querySelectorAll('.block:not(.empty)')) g.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const from = +g.dataset.key.split(':')[1], k = root.viewBox.baseVal.width / root.getBoundingClientRect().width, sx = x((from % 6) + 1), sy = from < 6 ? yA : yB, f = Math.max(k, root.viewBox.baseVal.height / root.getBoundingClientRect().height);
    let to = from, moved = false;
    const move = (m) => {
      const dx = (m.clientX - e.clientX) * f, dy = (m.clientY - e.clientY) * f;
      if (!moved && Math.hypot(dx, dy) < 9 * f) return;
      if (!moved) { moved = true; root.append(g); g.classList.add('dragged'); document.body.classList.add('moving'); }
      g.setAttribute('transform', `translate(${dx} ${dy})`);
      const col = Math.min(6, Math.max(1, Math.round((sx + dx - x(0)) / cw)));
      to = col - 1 + (Math.abs(sy + dy - yA) < Math.abs(sy + dy - yB) ? 0 : 6);
      root.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
      if (to !== from) root.querySelector(`[data-key="block:${to}"]`)?.classList.add('drop');
    };
    const up = (u) => {
      for (const [t, f2] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(t, f2);
      document.body.classList.remove('moving');
      if (!moved) return;
      g.addEventListener('click', (c) => c.stopImmediatePropagation(), { capture: true, once: true });
      g.classList.remove('dragged'); g.removeAttribute('transform');
      setTimeout(() => onMove(from, u.type === 'pointerup' ? to : from));
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); // on the window: moving the node in the drawing would drop a capture
  });
}

/** Two lines at most, about 16 characters each. */
function wrap(name) {
  if (name.length <= 16) return [name];
  const words = name.split(' '), cut = (s) => (s.length > 17 ? `${s.slice(0, 16)}…` : s);
  let a = words.shift();
  while (words.length && `${a} ${words[0]}`.length <= 16) a += ` ${words.shift()}`;
  return [cut(a), ...(words.length ? [cut(words.join(' '))] : [])];
}
