// Functions: start / stop any function of the loaded project (documented QLC+ websocket API).
//   QLC+API|getFunctionsList                  -> QLC+API|getFunctionsList|<id>|<name>|<id>|<name>...
//   QLC+API|getFunctionType|<id>              -> QLC+API|getFunctionType|<type>
//   QLC+API|getFunctionStatus|<id>            -> QLC+API|getFunctionStatus|Running|Stopped|Undefined
//   QLC+API|setFunctionStatus|<id>|<0|1>
// Replies carry no id, so requests are queued one at a time (Qlc.ask).
import { h, icon, Qlc, mountShell, toast } from './core.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'functions', qlc });

const TYPE_ICON = { scene: 'scene', chaser: 'chaser', efx: 'efx', collection: 'collection', script: 'script', rgbmatrix: 'rgbmatrix', show: 'show', sequence: 'sequence', audio: 'audio', video: 'video' };

/* ---------- toolbar ---------- */
const search = h('input', { class: 'input', type: 'search', placeholder: 'Filter functions…', 'aria-label': 'Filter functions', style: { width: '240px', maxWidth: '100%' } });
const refreshBtn = h('button', { class: 'btn', type: 'button', onclick: () => loadList(true) }, icon('refresh'), h('span', { class: 'hide-sm' }, 'Refresh'));
const stopAllBtn = h('button', { class: 'btn danger', type: 'button', 'aria-label': 'Stop all functions', 'data-tip': 'Stop every running function', onclick: stopAll }, icon('stopall'), h('span', { class: 'hide-sm' }, 'Stop all'));
shell.tools.append(search);
shell.toolsEnd.append(stopAllBtn, refreshBtn);

const chips = h('div', { class: 'fn-chips', role: 'group', 'aria-label': 'Filter by type' });
const list = h('div', { class: 'fn-list' });
const empty = h('div', { class: 'card empty-state', hidden: true }, h('h2', null, 'No functions reported'), h('p', null, 'Load a project in QLC+ that contains functions, then refresh.'));
shell.main.append(h('div', { class: 'fn-page' }, chips, empty, list));

const items = new Map(); // id -> { el, sub, name, type, running }
let typeFilter = 'all';

/* ---------- rendering ---------- */
function paint(it) {
  it.el.classList.toggle('is-running', it.running);
  it.toggle.replaceChildren(icon(it.running ? 'stop' : 'play'));
  it.toggle.title = it.running ? `Stop ${it.name}` : `Start ${it.name}`;
  it.toggle.setAttribute('aria-pressed', String(it.running));
  it.sub.replaceChildren(h('span', null, it.type || '…'), h('b', null, it.running ? 'Running' : 'Stopped'));
}

function build(id, name) {
  const it = { id, name, type: '', running: false };
  it.toggle = h('button', { class: 'fn-toggle', type: 'button', 'aria-label': `Toggle ${name}`, onclick: async () => {
    qlc.send(`QLC+API|setFunctionStatus|${id}|${it.running ? 0 : 1}`);
    await refreshStatus(it);
    paintChips();
    applyFilter();
  } });
  it.sub = h('div', { class: 'fn-sub' });
  it.ico = h('div', { class: 'fn-ico' }, icon('fn'));
  it.el = h('div', { class: 'fn-item' }, it.ico, h('div', { class: 'fn-meta' }, h('div', { class: 'fn-name', title: name }, name), it.sub), it.toggle);
  paint(it);
  return it;
}

async function refreshStatus(it) {
  const r = await qlc.ask(`getFunctionStatus|${it.id}`, 'getFunctionStatus');
  if (r) { it.running = r[0] === 'Running'; paint(it); }
}

function paintChips() {
  const all = [...items.values()];
  const types = [...new Set(all.map((i) => i.type).filter(Boolean))].sort();
  const running = all.filter((i) => i.running).length;
  const chip = (value, label, count) => h('button', {
    type: 'button', class: `chip${typeFilter === value ? ' is-active' : ''}`, 'aria-pressed': String(typeFilter === value),
    onclick: () => { typeFilter = value; paintChips(); applyFilter(); },
  }, label, h('span', { class: 'count' }, count));
  chips.replaceChildren(
    chip('all', 'All', all.length),
    chip('running', 'Running', running),
    ...types.map((t) => chip(`type:${t}`, t, all.filter((i) => i.type === t).length)));
  chips.hidden = all.length === 0;
  stopAllBtn.disabled = running === 0;
}

function applyFilter() {
  const q = search.value.trim().toLowerCase();
  for (const it of items.values()) {
    const okType = typeFilter === 'all' || (typeFilter === 'running' ? it.running : typeFilter === `type:${it.type}`);
    it.el.hidden = !(okType && (q === '' || it.name.toLowerCase().includes(q)));
  }
}

/* ---------- data ---------- */
async function loadList(announce = false) {
  if (!items.size) { empty.hidden = true; list.replaceChildren(...[0, 1, 2, 3, 4, 5].map(() => h('div', { class: 'skeleton', style: { height: '52px', borderRadius: 'var(--radius-lg)' } }))); } // first load
  const r = await qlc.ask('getFunctionsList', 'getFunctionsList', 4000);
  items.clear();
  list.replaceChildren();
  const pairs = r || [];
  empty.hidden = pairs.length > 0;
  for (let i = 0; i + 1 < pairs.length; i += 2) {
    const it = build(pairs[i], pairs[i + 1]);
    items.set(pairs[i], it);
    list.append(it.el);
  }
  paintChips();
  for (const it of items.values()) {
    const t = await qlc.ask(`getFunctionType|${it.id}`, 'getFunctionType');
    if (t) { it.type = t[0]; it.ico.replaceChildren(icon(TYPE_ICON[t[0].toLowerCase()] || 'fn')); }
    await refreshStatus(it);
  }
  paintChips();
  applyFilter();
  if (announce) toast(`${items.size} functions refreshed`, 'ok', 1500);
}

async function stopAll() {
  const running = [...items.values()].filter((i) => i.running);
  running.forEach((i) => qlc.send(`QLC+API|setFunctionStatus|${i.id}|0`));
  for (const it of running) await refreshStatus(it);
  paintChips();
  applyFilter();
  toast(`Stopped ${running.length} function${running.length === 1 ? '' : 's'}`, 'ok', 5000, {
    label: 'Undo', onClick: async () => { running.forEach((i) => qlc.send(`QLC+API|setFunctionStatus|${i.id}|1`)); for (const it of running) await refreshStatus(it); paintChips(); applyFilter(); },
  });
}

search.addEventListener('input', applyFilter);

// keep statuses fresh while the page is visible
let polling = false;
setInterval(async () => {
  if (polling || document.hidden || !items.size) return;
  polling = true;
  for (const it of items.values()) await refreshStatus(it);
  paintChips();
  applyFilter();
  polling = false;
}, 2500);

qlc.addEventListener('open', () => loadList());
qlc.connect();
