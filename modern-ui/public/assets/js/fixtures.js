// Fixtures: the patch (from QLC+'s fixture info API, or a .qxw), grouped, with live channel values and manual control.
//   QLC+API|getFixturesList / getFixtureInfo|<id> / getFixtureChannels|<id> / getFixtureGroupsList   (patched QLC+, see qlcplus-patch/)
//   QLC+API|getChannelsValues|<uni>|<first>|<count>   live values, polled while a fixture is expanded
//   CH|<absolute channel>|<value>                      set a channel (Simple Desk override)
//   QLC+API|sdResetChannel|<absolute channel>          release it again
// Universe and address are 1-based in the API; absolute channel = (universe - 1) * 512 + address.
import { h, icon, clamp, Qlc, mountShell, store, perFrame, toast } from './core.js';
import { makeEditable, createSegmented } from './ui.js';
import { parseFixtures } from './qxw.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'fixtures', qlc });

const GROUP_ICON = { 0: 'intensity', 1: 'colorwheel', 2: 'gobo', 3: 'speed', 4: 'pan', 5: 'tilt', 6: 'shutter', 7: 'prism', 8: 'beam', 9: 'star', 10: 'configure' };

/* ------------------------------------------------------------------ state */
let fixtures = [];             // [{ id, n, name, universe (0-based), address (0-based), channels, manufacturer, model, mode, type }]
let groups = [];               // [{ id, name, ids: [fixture id] }]
let source = '';               // where the patch came from
let apiSupported = false;
const chanMeta = new Map();    // fixture id -> [{ index, name, group, colour }] (only with the info API)
const rows = new Map();        // fixture id -> [row objects]: in the Groups view a fixture can appear once per group
const selected = new Set();
const expanded = new Set();
let filter = '';
let groupFilter = 'all';       // 'all' | 'group:<id>' | 'ungrouped'
let view = store.get('fx.view', 'list') === 'groups' ? 'groups' : 'list'; // 'list' = every fixture once, 'groups' = one section per QLC+ group
let warnings = new Map();      // fixture id -> { overlaps: [fixture], beyond: bool }

const absolute = (f, index) => f.universe * 512 + f.address + index; // index is 1-based within the fixture

/* ------------------------------------------------------------------ toolbar */
const search = h('input', { class: 'input', type: 'search', placeholder: 'Filter fixtures…', 'aria-label': 'Filter fixtures', style: { width: '240px', maxWidth: '100%' } });
const chips = h('div', { class: 'fx-chips', role: 'group', 'aria-label': 'Filter by group' });
const expandAll = h('button', { class: 'btn', type: 'button', onclick: () => toggleAll() }, icon('chevD'), h('span', { class: 'hide-sm' }, 'Expand all'));
const refreshBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'Reload the patch', onclick: () => load(true) }, icon('refresh'), h('span', { class: 'hide-sm' }, 'Refresh'));
const fileInput = h('input', { type: 'file', accept: '.qxw', hidden: true });
fileInput.addEventListener('change', () => { importWorkspace(fileInput.files[0]); fileInput.value = ''; });
const viewSeg = createSegmented({ options: [{ value: 'list', label: 'List', title: 'Every fixture once, with its groups as tags' }, { value: 'groups', label: 'Groups', title: 'One section per group' }], value: view, label: 'View', onChange: (v) => { view = v; store.set('fx.view', v); paintAll(); } });
shell.tools.append(search, viewSeg.el);
shell.toolsEnd.append(expandAll, refreshBtn, fileInput);

/* ------------------------------------------------------------------ page skeleton */
const bulk = h('div', { class: 'card fx-bulk', hidden: true, role: 'region', 'aria-label': 'Selected fixtures' });
const summary = h('div', { class: 'fx-summary' });
const body = h('div', { class: 'fx-body' });
shell.main.append(h('div', { class: 'fx-page' }, summary, chips, bulk, body));

/* ------------------------------------------------------------------ helpers */
function parseValue(raw) {
  const s = String(raw).trim().toLowerCase();
  if (s === 'full' || s === 'max') return 255;
  if (s === 'zero' || s === 'off') return 0;
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(s);
  if (pct) return clamp(Math.round((parseFloat(pct[1]) * 255) / 100), 0, 255);
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? undefined : clamp(n, 0, 255);
}
const range = (f) => `U${f.universe + 1} · ${f.address + 1}–${f.address + f.channels}`;
const fixtureLabel = (f) => f.name || `Fixture ${f.n}`;

function computeWarnings() {
  warnings = new Map();
  for (const f of fixtures) warnings.set(f.id, { overlaps: [], beyond: f.address + f.channels > 512 || f.address < 0 });
  for (let i = 0; i < fixtures.length; i++) {
    for (let j = i + 1; j < fixtures.length; j++) {
      const a = fixtures[i], b = fixtures[j];
      if (a.universe !== b.universe) continue;
      if (a.address < b.address + b.channels && b.address < a.address + a.channels) {
        warnings.get(a.id).overlaps.push(b);
        warnings.get(b.id).overlaps.push(a);
      }
    }
  }
}

/* ------------------------------------------------------------------ data */
async function load(announce = false) {
  paintSkeleton();
  const num = await qlc.ask('getFixturesNumber', 'getFixturesNumber', 2500);
  apiSupported = !!num && num[0] !== '' && Number.isInteger(Number(num[0]));
  fixtures = []; groups = []; chanMeta.clear(); rows.clear();
  if (apiSupported) {
    const list = (await qlc.ask('getFixturesList', 'getFixturesList', 4000)) || [];
    for (let i = 0; i + 4 < list.length; i += 5) {
      fixtures.push({ id: +list[i], name: list[i + 1], universe: +list[i + 2] - 1, address: +list[i + 3] - 1, channels: +list[i + 4], manufacturer: '', model: '', mode: '', type: '' });
    }
    fixtures.sort((a, b) => a.id - b.id).forEach((f, i) => { f.n = i + 1; });
    const g = (await qlc.ask('getFixtureGroupsList', 'getFixtureGroupsList', 2500)) || [];
    for (let i = 0; i + 2 < g.length; i += 3) groups.push({ id: +g[i], name: g[i + 1], ids: g[i + 2] ? g[i + 2].split(',').map(Number) : [] });
    source = 'QLC+ (live)';
  } else {
    try {
      const r = await fetch('/__fixtures', { cache: 'no-store' });
      if (r.ok) { const p = await r.json(); if (p.fixtures?.length) { fixtures = p.fixtures; source = p.source || 'server'; } }
    } catch { /* not behind server.js */ }
    if (!fixtures.length) {
      const local = store.get('fixtures', null);
      if (local?.fixtures?.length) { fixtures = local.fixtures; source = 'a workspace loaded in this browser'; }
    }
  }
  computeWarnings();
  viewSeg.el.hidden = !groups.length;
  paintChips();
  paintAll();
  if (announce) toast(`${fixtures.length} fixture${fixtures.length === 1 ? '' : 's'} loaded`, 'ok', 1600);
  if (apiSupported) fillInfo(); // model / mode / type, one request each, in the background
  focusFromHash();
}

async function fillInfo() {
  for (const f of fixtures) {
    if (f.model) continue;
    const r = await qlc.ask(`getFixtureInfo|${f.id}`, 'getFixtureInfo', 1200);
    if (!r || r.length < 9) continue;
    Object.assign(f, { manufacturer: r[2], model: r[3], mode: r[4], type: r[5] });
    rows.get(f.id)?.forEach((r) => r.paintSub());
  }
}

async function loadChannels(f) {
  if (chanMeta.has(f.id)) return chanMeta.get(f.id);
  let meta = [];
  if (apiSupported) {
    const r = (await qlc.ask(`getFixtureChannels|${f.id}`, 'getFixtureChannels', 1500)) || [];
    for (let i = 0; i + 3 < r.length; i += 4) meta.push({ index: +r[i], name: r[i + 1], group: r[i + 2], colour: r[i + 3] });
  }
  if (meta.length < f.channels) meta = Array.from({ length: f.channels }, (_, i) => meta[i] || { index: i + 1, name: `Channel ${i + 1}`, group: '', colour: '' });
  chanMeta.set(f.id, meta);
  return meta;
}

async function importWorkspace(file) {
  if (!file) return;
  const text = await file.text();
  let ok = false;
  try { ok = (await fetch('/__fixtures', { method: 'POST', body: text })).ok; } catch { /* parse locally below */ }
  if (!ok) store.set('fixtures', { fixtures: parseFixtures(text) });
  await load();
  toast(fixtures.length ? `${fixtures.length} fixtures loaded from ${file.name}` : `No fixtures found in ${file.name}`, fixtures.length ? 'ok' : 'error');
}

/* ------------------------------------------------------------------ rendering */
function paintSkeleton() {
  summary.replaceChildren();
  body.replaceChildren(...[0, 1, 2, 3].map(() => h('div', { class: 'card fx-skel' }, h('div', { class: 'skeleton', style: { width: '32px', height: '32px' } }), h('div', { class: 'skeleton', style: { flex: 1, height: '16px' } }), h('div', { class: 'skeleton', style: { width: '120px', height: '16px' } }))));
}

function paintChips() {
  chips.replaceChildren();
  const inGroup = new Set(groups.flatMap((g) => g.ids));
  const ungrouped = fixtures.filter((f) => !inGroup.has(f.id)).length;
  if (!fixtures.length || (!groups.length)) return;
  const chip = (value, label, count) => h('button', { type: 'button', class: `chip${groupFilter === value ? ' is-active' : ''}`, 'aria-pressed': String(groupFilter === value), onclick: () => { groupFilter = value; paintChips(); paintAll(); } }, label, h('span', { class: 'count' }, count));
  chips.append(chip('all', 'All fixtures', fixtures.length), ...groups.map((g) => chip(`group:${g.id}`, g.name, g.ids.filter((id) => fixtures.some((f) => f.id === id)).length)));
  if (ungrouped && groups.length) chips.append(chip('ungrouped', 'Ungrouped', ungrouped));
}

function matches(f) {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  const hay = `${f.n} ${fixtureLabel(f)} ${f.manufacturer} ${f.model} ${f.mode} ${f.type} u${f.universe + 1} ${f.address + 1}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

const groupsOf = (f) => groups.filter((g) => g.ids.includes(f.id) && g.ids.length < fixtures.length); // a group that holds every fixture says nothing

function sections() {
  const byId = new Map(fixtures.map((f) => [f.id, f]));
  const out = [];
  const used = new Set();
  if (groups.length && view === 'list') {
    const g = groupFilter.startsWith('group:') ? groups.find((x) => x.id === +groupFilter.slice(6)) : null;
    const inAny = new Set(groups.flatMap((x) => x.ids));
    const items = groupFilter === 'ungrouped' ? fixtures.filter((x) => !inAny.has(x.id)) : g ? g.ids.map((id) => byId.get(id)).filter(Boolean) : fixtures;
    out.push({ key: 'list', name: '', items });
  } else if (groups.length) {
    for (const g of groups) {
      const members = g.ids.map((id) => byId.get(id)).filter(Boolean);
      members.forEach((f) => used.add(f.id));
      if (groupFilter === 'all' || groupFilter === `group:${g.id}`) out.push({ key: `g${g.id}`, name: g.name, items: members });
    }
    const rest = fixtures.filter((f) => !used.has(f.id));
    if (rest.length && (groupFilter === 'all' || groupFilter === 'ungrouped')) out.push({ key: 'rest', name: 'Ungrouped', items: rest });
  } else {
    out.push({ key: 'all', name: '', items: fixtures });
  }
  return out;
}

function paintAll() {
  rows.clear();
  if (!fixtures.length) {
    summary.replaceChildren();
    bulk.hidden = true;
    body.replaceChildren(h('div', { class: 'card empty-state' },
      icon('fixture'),
      h('h2', null, apiSupported ? 'No fixtures yet' : 'No fixture list available'),
      h('p', null, apiSupported
        ? 'QLC+ reports no fixtures. Add some in QLC+, then press Refresh.'
        : 'This QLC+ build does not publish its patch. Load the workspace (.qxw) you saved in QLC+, or start server.js with --project <file.qxw>. A QLC+ built with qlcplus-patch/ lists fixtures live, with channel names.'),
      h('div', { class: 'fx-empty-actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => fileInput.click() }, icon('upload'), 'Load .qxw'),
        h('button', { class: 'btn', type: 'button', onclick: () => load(true) }, icon('refresh'), 'Refresh'))));
    return;
  }
  const conflicts = [...warnings.values()].filter((w) => w.overlaps.length || w.beyond).length;
  summary.replaceChildren(...[
    h('span', null, h('b', null, fixtures.length), ` fixture${fixtures.length === 1 ? '' : 's'} · ${fixtures.reduce((a, f) => a + f.channels, 0)} channels`),
    conflicts ? h('span', { class: 'badge warn', title: 'Fixtures that overlap or run past channel 512' }, `${conflicts} address warning${conflicts === 1 ? '' : 's'}`) : null,
    h('span', { class: 'fx-source' }, `From ${source}`)].filter(Boolean));
  const nodes = [];
  for (const s of sections()) {
    const items = s.items.filter(matches);
    if (!items.length && filter) continue;
    nodes.push(buildSection(s, items));
  }
  if (!nodes.length) nodes.push(h('div', { class: 'card empty-state' }, h('h2', null, 'No fixture matches'), h('p', null, 'Clear the filter to see the whole patch.')));
  body.replaceChildren(...nodes);
  paintBulk();
  paintExpandAll();
}

function buildSection(s, items) {
  const all = items.length > 0 && items.every((f) => selected.has(f.id));
  const some = items.some((f) => selected.has(f.id));
  const head = s.name ? h('div', { class: 'fx-section-head' },
    h('label', { class: 'fx-check', 'data-tip': 'Select every fixture of this group' }, h('input', { type: 'checkbox', checked: all, 'aria-label': `Select all of ${s.name}`, onchange: (e) => { items.forEach((f) => (e.target.checked ? selected.add(f.id) : selected.delete(f.id))); paintAll(); } }), h('span')),
    h('h2', null, s.name), h('span', { class: 'badge' }, items.length), some && !all ? h('span', { class: 'fx-partial' }, 'partly selected') : null) : null;
  if (head && some && !all) head.querySelector('input').indeterminate = true;
  const list = h('div', { class: 'fx-list' }, items.map((f) => buildRow(f)));
  return h('section', { class: 'fx-section' }, head, list);
}

function buildRow(f) {
  // a fixture can be in several groups: each appearance is its own row, the live bits belong to the latest one
  const w = warnings.get(f.id);
  const check = h('label', { class: 'fx-check' }, h('input', { type: 'checkbox', checked: selected.has(f.id), 'aria-label': `Select ${fixtureLabel(f)}`, onchange: (e) => { e.target.checked ? selected.add(f.id) : selected.delete(f.id); (rows.get(f.id) || []).forEach((r) => { r.el.classList.toggle('is-selected', selected.has(f.id)); r.el.querySelector('.fx-check input').checked = selected.has(f.id); }); paintBulk(); } }), h('span'));
  const sub = h('div', { class: 'fx-sub' });
  const tags = view === 'list' ? groupsOf(f) : [];
  const toggle = h('button', { class: 'fx-toggle', type: 'button', 'aria-expanded': 'false', 'aria-label': `Show channels of ${fixtureLabel(f)}`, onclick: () => setExpanded(f, !expanded.has(f.id)) }, icon('chevD'));
  const badges = h('div', { class: 'fx-badges' },
    w?.overlaps.length ? h('span', { class: 'badge warn', title: `Overlaps ${w.overlaps.map((o) => `#${o.n} ${fixtureLabel(o)}`).join(', ')}` }, `overlaps #${w.overlaps.map((o) => o.n).join(', #')}`) : null,
    w?.beyond ? h('span', { class: 'badge bad', title: 'The fixture runs past DMX channel 512 of its universe' }, 'beyond 512') : null);
  const chans = h('div', { class: 'fx-chans', hidden: true });
  const head = h('div', { class: 'fx-head', onclick: (e) => { if (e.target.closest('.fx-check, .fx-toggle, .fx-badges')) return; setExpanded(f, !expanded.has(f.id)); } },
    check, h('span', { class: 'fx-n' }, f.n), h('div', { class: 'fx-meta' }, h('div', { class: 'fx-name', title: fixtureLabel(f) }, fixtureLabel(f)), sub),
    badges, h('span', { class: 'fx-addr' }, range(f), h('small', null, ` ${f.channels}ch`)), toggle);
  const el = h('article', { class: `card fx-row${selected.has(f.id) ? ' is-selected' : ''}`, id: `fx-${f.id}`, tabindex: -1 }, head, chans);
  const row = { f, el, chans, toggle, vals: new Map(), built: false, paintSub: () => {
    sub.replaceChildren(...[f.type, [f.manufacturer, f.model].filter(Boolean).join(' '), f.mode].filter(Boolean).map((t, i) => h('span', { class: i === 0 ? 'fx-type' : '' }, t)));
    if (!sub.childNodes.length) sub.append(h('span', null, apiSupported ? '…' : 'Name and address from the workspace'));
    sub.append(...tags.map((g) => h('span', { class: 'fx-tag' }, g.name)));
  } };
  row.paintSub();
  head.addEventListener('keydown', (e) => { if (e.target === head && (e.key === 'Enter')) { e.preventDefault(); setExpanded(f, !expanded.has(f.id)); } });
  head.tabIndex = 0;
  head.addEventListener('keydown', (e) => { if (e.target === head && e.key === ' ') { e.preventDefault(); check.querySelector('input').click(); } });
  if (!rows.has(f.id)) rows.set(f.id, []);
  rows.get(f.id).push(row);
  if (expanded.has(f.id)) setExpanded(f, true, true);
  return el;
}

async function setExpanded(f, on) {
  const mine = rows.get(f.id);
  if (!mine) return;
  on ? expanded.add(f.id) : expanded.delete(f.id);
  for (const row of mine) {
    row.el.classList.toggle('is-open', on);
    row.toggle.setAttribute('aria-expanded', String(on));
    row.chans.hidden = !on;
    if (on && !row.built && !row.building) {
      row.building = true;
      row.chans.replaceChildren(h('div', { class: 'skeleton', style: { height: '28px', margin: '8px 0' } }));
      const meta = await loadChannels(f);
      row.chans.replaceChildren(...meta.map((m) => buildChannel(row, f, m)));
      row.built = true;
    }
  }
  paintExpandAll();
  if (on) poll();
}

function buildChannel(row, f, m) {
  const abs = absolute(f, m.index);
  const item = { value: 0, abs };
  const fill = h('i', { class: 'fx-fill' });
  const bar = h('div', { class: 'fx-bar', role: 'slider', tabindex: 0, 'aria-label': `${m.name} (channel ${m.index})`, 'aria-valuemin': 0, 'aria-valuemax': 255, 'aria-valuenow': 0 }, fill);
  const valueEl = h('span', { class: 'fx-value num' });
  const send = perFrame((v) => qlc.send(`CH|${abs}|${v}`));
  const paint = () => { fill.style.width = `${(item.value / 255) * 100}%`; bar.setAttribute('aria-valuenow', item.value); row.el.querySelector(`[data-idx="${m.index}"]`)?.classList.toggle('is-active', item.value > 0); };
  const setValue = (v) => { item.value = v; paint(); item.editor.show(); send(v); };
  item.editor = makeEditable(valueEl, {
    get: () => item.value, label: `${m.name} value`, parse: parseValue, onCommit: (v) => setValue(v),
  });
  let dragging = false;
  const fromEvent = (ev) => { const r = bar.getBoundingClientRect(); setValue(clamp(Math.round(((ev.clientX - r.left) / r.width) * 255), 0, 255)); };
  bar.addEventListener('pointerdown', (ev) => { ev.preventDefault(); bar.setPointerCapture(ev.pointerId); dragging = true; item.dragging = true; bar.focus({ preventScroll: true }); fromEvent(ev); });
  bar.addEventListener('pointermove', (ev) => { if (dragging) fromEvent(ev); });
  const end = () => { dragging = false; item.dragging = false; };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('keydown', (ev) => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 16, PageDown: -16 }[ev.key];
    if (d === undefined) return;
    ev.preventDefault();
    setValue(clamp(item.value + d * (ev.shiftKey && Math.abs(d) === 1 ? 10 : 1), 0, 255));
  });
  const release = h('button', { class: 'fx-release', type: 'button', title: `Release channel ${m.index}`, 'aria-label': `Release ${m.name}`, onclick: () => {
    const was = item.value;
    qlc.send(`QLC+API|sdResetChannel|${abs}`);
    toast(`Released ${m.name}`, 'ok', 5000, was > 0 ? { label: 'Undo', onClick: () => { setValue(was); } } : null);
    setTimeout(poll, 150);
  } }, icon('x'));
  const dot = m.colour ? h('i', { class: 'fx-dot', style: { background: m.colour } }) : h('i', { class: 'fx-glyph' }, icon(GROUP_ICON[parseInt(m.group, 10)] || 'other'));
  const el = h('div', { class: 'fx-chan', 'data-idx': m.index }, h('span', { class: 'fx-idx num' }, m.index), dot, h('span', { class: 'fx-cname', title: m.name }, m.name), bar, valueEl, release);
  row.vals.set(m.index, item);
  item.editor.show();
  return el;
}

/* ------------------------------------------------------------------ live values */
let polling = false;
async function poll() {
  if (polling || document.hidden || !qlc.isOpen) return;
  const open = [...expanded].flatMap((id) => rows.get(id) || []).filter((r) => r.built);
  if (!open.length) return;
  polling = true;
  try {
    const perUni = new Map(); // universe -> [first, last] (1-based channel numbers)
    for (const r of open) {
      const first = r.f.address + 1, last = r.f.address + r.f.channels;
      const cur = perUni.get(r.f.universe);
      perUni.set(r.f.universe, cur ? [Math.min(cur[0], first), Math.max(cur[1], last)] : [first, last]);
    }
    for (const [uni, [first, last]] of perUni) {
      const count = Math.min(512, last) - first + 1;
      const res = await qlc.ask(`getChannelsValues|${uni + 1}|${first}|${count}`, 'getChannelsValues', 900);
      if (!res) continue;
      const stride = res.length % 4 === 0 ? 4 : 3;
      const values = new Map();
      for (let i = 0; i + 1 < res.length; i += stride) values.set(parseInt(res[i], 10), parseInt(res[i + 1], 10) || 0);
      for (const r of open.filter((x) => x.f.universe === uni)) {
        for (const [index, item] of r.vals) {
          const v = values.get(r.f.address + index);
          if (v === undefined || item.dragging || item.editor.editing) continue;
          if (v !== item.value) {
            item.value = v;
            r.el.querySelector(`[data-idx="${index}"] .fx-fill`).style.width = `${(v / 255) * 100}%`;
            r.el.querySelector(`[data-idx="${index}"]`).classList.toggle('is-active', v > 0);
            item.editor.show();
          }
        }
      }
    }
  } finally { polling = false; }
}
setInterval(poll, 250);
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

/* ------------------------------------------------------------------ expand all */
function toggleAll() {
  const allOpen = fixtures.length > 0 && fixtures.every((f) => expanded.has(f.id) || !rows.has(f.id));
  for (const f of fixtures) if (rows.has(f.id)) setExpanded(f, !allOpen);
}
function paintExpandAll() {
  const visible = fixtures.filter((f) => rows.has(f.id));
  const allOpen = visible.length > 0 && visible.every((f) => expanded.has(f.id));
  expandAll.replaceChildren(icon(allOpen ? 'chevU' : 'chevD'), h('span', { class: 'hide-sm' }, allOpen ? 'Collapse all' : 'Expand all'));
  expandAll.disabled = !visible.length;
}

/* ------------------------------------------------------------------ bulk: one channel of every selected fixture (the keypad's OF, with the mouse) */
const bulkTarget = h('select', { class: 'select sm', 'aria-label': 'Channel to set' });
const bulkValue = h('input', { class: 'input sm fx-bulk-value', type: 'text', inputmode: 'numeric', value: '255', 'aria-label': 'Value (0–255, 50%, full, zero)', placeholder: '0–255 or 50%' });
const bulkInfo = h('span', { class: 'fx-bulk-info' });
const bulkSet = h('button', { class: 'btn primary sm', type: 'button', onclick: () => applyBulk(false) }, 'Set');
const bulkRelease = h('button', { class: 'btn sm', type: 'button', onclick: () => applyBulk(true) }, 'Release');
const bulkClear = h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { selected.clear(); paintAll(); } }, 'Clear selection');
const bulkSlider = h('input', { class: 'fx-bulk-range', type: 'range', min: 0, max: 255, value: 255, 'aria-label': 'Value slider' });
bulk.append(h('div', { class: 'fx-bulk-row' }, bulkInfo, bulkTarget, bulkSlider, bulkValue, bulkSet, bulkRelease, bulkClear));
bulkSlider.addEventListener('input', () => { bulkValue.value = bulkSlider.value; applyBulk(false, true); });
bulkValue.addEventListener('input', () => { const v = parseValue(bulkValue.value); if (v !== undefined) bulkSlider.value = v; });
bulkValue.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyBulk(false); } e.stopPropagation(); });

async function paintBulk() {
  const sel = fixtures.filter((f) => selected.has(f.id));
  bulk.hidden = sel.length === 0;
  if (!sel.length) return;
  bulkInfo.textContent = `${sel.length} selected`;
  const metas = await Promise.all(sel.map((f) => loadChannels(f)));
  const maxCh = Math.max(...sel.map((f) => f.channels));
  const names = apiSupported ? [...new Set(metas.flat().map((m) => m.name))].sort((a, b) => a.localeCompare(b)) : [];
  const prev = bulkTarget.value;
  bulkTarget.replaceChildren(
    h('optgroup', { label: 'By channel number' }, Array.from({ length: maxCh }, (_, i) => h('option', { value: `n:${i + 1}` }, `Channel ${i + 1}`))),
    names.length ? h('optgroup', { label: 'By channel name' }, names.map((n) => h('option', { value: `m:${n}` }, n))) : null);
  if ([...bulkTarget.options].some((o) => o.value === prev)) bulkTarget.value = prev;
}

function applyBulk(release, quiet = false) {
  const sel = fixtures.filter((f) => selected.has(f.id));
  const target = bulkTarget.value;
  if (!sel.length || !target) return;
  const v = parseValue(bulkValue.value);
  if (!release && v === undefined) { toast('Enter a value from 0 to 255 (or 50%, full, zero)', 'error'); return; }
  let done = 0;
  const abss = [];
  for (const f of sel) {
    let index = 0;
    if (target.startsWith('n:')) index = parseInt(target.slice(2), 10);
    else { const m = (chanMeta.get(f.id) || []).find((x) => x.name === target.slice(2)); index = m ? m.index : 0; }
    if (index < 1 || index > f.channels) continue;
    const abs = absolute(f, index);
    abss.push(abs);
    qlc.send(release ? `QLC+API|sdResetChannel|${abs}` : `CH|${abs}|${v}`);
    done++;
  }
  if (!quiet) toast(done ? `${release ? 'Released' : `Set ${v} on`} ${done} fixture${done === 1 ? '' : 's'}` : 'None of the selected fixtures has that channel', done ? 'ok' : 'error', 2200);
  setTimeout(poll, 150);
}

/* ------------------------------------------------------------------ hash (#<id>) from the command palette */
function focusFromHash() {
  const id = parseInt(location.hash.slice(1), 10);
  if (Number.isNaN(id)) return;
  const f = fixtures.find((x) => x.id === id);
  if (!f || !rows.has(id)) return;
  setExpanded(f, true);
  const first = rows.get(id)[0];
  first.el.scrollIntoView({ block: 'center' });
  first.el.classList.add('is-flash');
  setTimeout(() => first.el.classList.remove('is-flash'), 1600);
}
window.addEventListener('hashchange', focusFromHash);

/* ------------------------------------------------------------------ wiring */
search.addEventListener('input', () => { filter = search.value; paintAll(); });
shell.addCommands(() => [
  { section: 'Fixtures page', label: 'Expand or collapse every fixture', icon: 'chevD', run: () => toggleAll() },
  { section: 'Fixtures page', label: 'Reload the patch', icon: 'refresh', run: () => load(true) },
  { section: 'Fixtures page', label: 'Select every fixture', icon: 'check', run: () => { fixtures.forEach((f) => selected.add(f.id)); paintAll(); } },
  { section: 'Fixtures page', label: 'Clear the selection', icon: 'x', run: () => { selected.clear(); paintAll(); } },
]);
qlc.addEventListener('open', () => load());
paintSkeleton();
qlc.connect();
