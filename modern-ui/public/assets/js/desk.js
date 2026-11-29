// Simple Desk: one fader per DMX channel, paged, per universe.
//   read:  QLC+API|getChannelsValues|<uni>|<first>|<count>  ->  QLC+API|getChannelsValues|(<ch>|<value>|<type>|<override>)*
//   write: CH|<absolute channel>|<value>        reset: QLC+API|sdResetChannel|<abs>  /  QLC+API|sdResetUniverse|<uni>
import { h, icon, Qlc, mountShell, store, perFrame, toast, confirmDialog, snapshotOverrides } from './core.js';
import { createFader, createSegmented, makeEditable } from './ui.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'desk', qlc, wide: true });

const GROUP_ICON = { 0: 'intensity', 1: 'colorwheel', 2: 'gobo', 3: 'speed', 4: 'pan', 5: 'tilt', 6: 'shutter', 7: 'prism', 8: 'beam', 9: 'star', 10: 'configure' };
const PER_PAGE = [8, 16, 24, 32, 48, 64];

let universe = Math.max(1, store.get('desk.universe', 1));
let perPage = PER_PAGE.includes(store.get('desk.perPage', 32)) ? store.get('desk.perPage', 32) : 32;
let page = 1;
let uniNames = [1, 2, 3, 4].map((n) => `Universe ${n}`);
const maxPages = () => Math.ceil(512 / perPage);

/* ---------- toolbar ---------- */
const uniHost = h('div', { class: 'toolbar-group', style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } });
const perSel = h('select', { class: 'select', 'aria-label': 'Faders per page' }, PER_PAGE.map((n) => h('option', { value: n }, `${n} faders`)));
perSel.value = String(perPage);
const pageLabel = h('span', { class: 'sd-page-label' });
const pager = h('div', { class: 'sd-pager' },
  h('button', { class: 'btn icon', type: 'button', 'aria-label': 'Previous page', onclick: () => go(-1) }, icon('chevL')),
  pageLabel,
  h('button', { class: 'btn icon', type: 'button', 'aria-label': 'Next page', onclick: () => go(1) }, icon('chevR')));
const resetBtn = h('button', { class: 'btn danger', type: 'button', 'data-tip': 'Release every manual channel of this universe', onclick: resetUniverse }, icon('x'), 'Reset universe');
shell.tools.append(uniHost, perSel, pager);
shell.toolsEnd.append(resetBtn);

function setUniverses(names) {
  uniNames = names;
  if (universe > names.length) universe = 1;
  uniHost.replaceChildren(h('span', { class: 'toolbar-label' }, 'Universe'));
  if (names.length <= 4) {
    const seg = createSegmented({
      options: names.map((n, i) => ({ value: i + 1, label: String(i + 1), title: n })), value: universe, label: 'Universe',
      onChange: (v) => { universe = v; store.set('desk.universe', universe); page = 1; paintPager(); request(); },
    });
    uniHost.append(seg.el);
  } else {
    const sel = h('select', { class: 'select', 'aria-label': 'Universe' }, names.map((n, i) => h('option', { value: i + 1 }, n)));
    sel.value = String(universe);
    sel.addEventListener('change', () => { universe = parseInt(sel.value, 10); store.set('desk.universe', universe); page = 1; paintPager(); request(); });
    uniHost.append(sel);
  }
}
setUniverses(uniNames);
// The stock page lists the configured universes by name; reuse that so labels match QLC+.
fetch('/simpleDesk').then((r) => r.text()).then((html) => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const names = [...doc.querySelectorAll('#universeSelect option')].map((o) => o.textContent.trim());
  if (names.length) setUniverses(names);
}).catch(() => {});

/* ---------- stage ---------- */
const stage = h('div', { class: 'sd-stage', role: 'group', 'aria-label': 'DMX faders' });
shell.main.classList.add('no-scroll');
shell.main.append(stage);

const firstChannel = () => (page - 1) * perPage + 1;
const absolute = (ch) => (universe - 1) * 512 + ch;

function paintPager() {
  const last = Math.min(512, firstChannel() + perPage - 1);
  pageLabel.textContent = `${firstChannel()}–${last}`;
  pageLabel.title = `Page ${page} of ${maxPages()}`;
}
function go(d) {
  page += d;
  if (page < 1) page = maxPages();
  if (page > maxPages()) page = 1;
  paintPager();
  request();
}
function request() {
  qlc.send(`QLC+API|getChannelsValues|${universe}|${firstChannel()}|${perPage}`);
}

async function resetUniverse() {
  const name = uniNames[universe - 1] || `Universe ${universe}`;
  const ok = await confirmDialog({
    title: `Reset ${name}?`, danger: true, confirm: 'Reset universe',
    body: h('span', null, 'Releases every manual Simple Desk channel of ', h('b', null, name), '. Functions and the Virtual Console take over again.'),
  });
  if (!ok) return;
  const snap = await snapshotOverrides(qlc, universe);
  qlc.send(`QLC+API|sdResetUniverse|${universe}`);
  page = 1;
  paintPager();
  request();
  toast(snap.length ? `${name} reset (${snap.length} manual channel${snap.length === 1 ? "" : "s"} released)` : `${name} reset`, 'ok', 8000,
    snap.length ? { label: 'Undo', onClick: () => { snap.forEach(([abs, v]) => qlc.send(`CH|${abs}|${v}`)); setTimeout(request, 150); } } : null);
}

/* ---------- channels ---------- */
const channels = new Map(); // channel number -> { el, fader, valueEl, top }
let layoutKey = '';

const sendValue = new Map();
const flush = perFrame(() => {
  for (const [abs, v] of sendValue) qlc.send(`CH|${abs}|${v}`);
  sendValue.clear();
});

function topNode(type) {
  const node = h('div', { class: 'sd-top', 'data-type': type });
  if (!type) { node.classList.add('is-empty'); return node; }
  const parts = type.split('.');
  if (parts.length > 1 && parts[1] !== '#000000') {
    node.classList.add('is-color');
    node.style.background = parts[1];
  } else {
    const key = parts.length > 1 ? 0 : parseInt(type, 10);
    node.append(icon(GROUP_ICON[key] || 'other'));
  }
  return node;
}

function buildChannel(ch, value, type, overriding) {
  const valueEl = h('div', { class: 'sd-value' });
  const item = { value };
  const setLevel = (v) => {
    item.value = v;
    if (!item.editor?.editing) item.editor?.show();
    item.el.classList.toggle('is-active', v > 0);
    sendValue.set(absolute(ch), v);
    flush();
  };
  const fader = createFader({ min: 0, max: 255, value, label: `Channel ${ch}`, onInput: setLevel });
  item.editor = makeEditable(valueEl, {
    get: () => item.value, label: `Channel ${ch} value`,
    parse: (raw) => { const n = parseInt(raw, 10); return Number.isNaN(n) ? undefined : Math.min(255, Math.max(0, n)); },
    onCommit: (v) => { fader.set(v); setLevel(v); },
  });
  const reset = h('button', {
    class: 'sd-reset', type: 'button', title: `Release channel ${ch}`, 'aria-label': `Release channel ${ch}`,
    onclick: () => {
      const was = item.value;
      qlc.send(`QLC+API|sdResetChannel|${absolute(ch)}`);
      toast(`Released channel ${ch}`, 'ok', 6000, was > 0 ? { label: 'Undo', onClick: () => { qlc.send(`CH|${absolute(ch)}|${was}`); setTimeout(request, 150); } } : null);
    },
  }, icon('x'));
  const el = h('div', { class: `sd-ch${overriding ? ' is-active' : ''}`, 'data-ch': ch },
    topNode(type), valueEl, h('div', { class: 'sd-fader' }, fader.el), h('div', { class: 'sd-num' }, ch), reset);
  Object.assign(item, { el, fader, valueEl, type, top: el.firstChild });
  channels.set(ch, item);
  return item;
}

function draw(msg) {
  const p = msg.split('|');
  const payload = p.length - 2;
  const stride = payload % 4 === 0 ? 4 : 3; // newer builds append the "override" flag
  const total = Math.floor(payload / stride);
  if (total <= 0) return;
  const first = parseInt(p[2], 10);
  if (first !== firstChannel() || total !== Math.min(perPage, 512 - first + 1)) return; // answer to some other request (e.g. an undo snapshot)
  const key = `${universe}:${first}:${total}`;
  const rebuild = key !== layoutKey;
  if (rebuild) { channels.clear(); stage.replaceChildren(); layoutKey = key; }
  for (let i = 2; i + 1 < p.length; i += stride) {
    const ch = parseInt(p[i], 10);
    const v = parseInt(p[i + 1], 10) || 0;
    const type = p[i + 2] || '';
    const ov = stride === 4 ? p[i + 3] === '1' || p[i + 3] === 'true' : false;
    if (rebuild) { stage.append(buildChannel(ch, v, type, ov).el); continue; }
    const c = channels.get(ch);
    if (!c) continue;
    if (!c.fader.dragging && !c.editor.editing) { c.fader.set(v); c.value = v; c.editor.show(); }
    c.el.classList.toggle('is-active', stride === 4 ? ov : v > 0);
    if (c.type !== type) { const n = topNode(type); c.top.replaceWith(n); c.top = n; c.type = type; }
  }
}

qlc.onMessage((m) => { if (m.startsWith('QLC+API|getChannelsValues|')) draw(m); });
shell.addCommands(() => [
  ...uniNames.map((n, i) => ({ section: 'Simple Desk', label: `Universe ${i + 1}${n && n !== `Universe ${i + 1}` ? `: ${n}` : ''}`, hint: i + 1 === universe ? 'current universe' : 'Show this universe', icon: 'sliders', keywords: 'dmx', run: () => { universe = i + 1; store.set('desk.universe', universe); page = 1; setUniverses(uniNames); paintPager(); request(); } })),
  { section: 'Simple Desk', label: 'Next page of faders', icon: 'chevR', run: () => go(1) },
  { section: 'Simple Desk', label: 'Previous page of faders', icon: 'chevL', run: () => go(-1) },
]);
qlc.addEventListener('open', request);
setInterval(() => { if (!document.hidden && ![...channels.values()].some((c) => c.fader.dragging || c.editor.editing)) request(); }, 700);

perSel.addEventListener('change', () => { perPage = parseInt(perSel.value, 10); store.set('desk.perPage', perPage); page = 1; paintPager(); request(); });
paintPager();
qlc.connect();
