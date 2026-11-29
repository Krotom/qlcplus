// Settings: universe routing, audio devices, user fixtures and project loading.
//
// QLC+ only renders its configuration as server-side HTML (/config) and applies changes through websocket
// messages "QLC+IO|<CMD>|<universe>|<value>". So we read /config once, scrape the current state out of it,
// and send the very same messages the stock page does.
import { h, icon, Qlc, mountShell, toast } from './core.js';
import { createSwitch } from './ui.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'settings', qlc });

const root = h('div', { class: 'page' });
shell.main.append(root);

const refreshBtn = h('button', { class: 'btn', type: 'button', onclick: () => load(true) }, icon('refresh'), h('span', { class: 'hide-sm' }, 'Refresh'));
const stockLink = h('a', { class: 'btn', href: '/config', 'data-tip': 'Open the original QLC+ configuration page' }, icon('link'), h('span', { class: 'hide-sm' }, 'Original page'));
shell.tools.append(h('span', { class: 'toolbar-label' }, 'Settings apply immediately'));
shell.toolsEnd.append(stockLink, refreshBtn);

const io = (cmd, uni, value) => {
  if (!qlc.send(`QLC+IO|${cmd}|${uni}|${value}`)) toast('Not connected to QLC+', 'error');
};

/* ---------- scrape /config ---------- */
function parseSelect(sel) {
  const m = /ioChanged\('(\w+)'\s*,\s*(?:(\d+)\s*,)?/.exec(sel.getAttribute('onchange') || '');
  if (!m) return null;
  const options = [...sel.options].map((o) => ({ value: o.value, label: o.textContent.trim(), selected: o.hasAttribute('selected') }));
  const chosen = options.find((o) => o.selected) || options[0];
  return { cmd: m[1], uni: m[2] !== undefined ? Number(m[2]) : null, options, value: chosen?.value };
}

function parseConfig(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = { universes: [], audio: {}, fixtures: [], hasAuth: !!doc.querySelector('#auth-passwords-table') };
  for (const tr of doc.querySelectorAll('tr')) {
    const sels = [...tr.querySelectorAll('select')].map(parseSelect).filter(Boolean);
    if (!sels.length) continue;
    if (sels[0].cmd.startsWith('AUDIO')) {
      for (const s of sels) out.audio[s.cmd] = s;
      continue;
    }
    const uni = sels[0].uni;
    if (uni === null) continue;
    const u = { index: uni, name: tr.querySelector('td')?.textContent.trim() || `Universe ${uni + 1}`, fields: {}, passthrough: false };
    for (const s of sels) u.fields[s.cmd] = s;
    const cb = tr.querySelector('input[type=checkbox]');
    if (cb) u.passthrough = cb.hasAttribute('checked');
    const chans = tr.querySelector('input[type=text]');
    if (chans) u.channels = chans.getAttribute('value') ?? '';
    out.universes.push(u);
  }
  // Fixtures table: the one whose header says "File name"
  for (const t of doc.querySelectorAll('table')) {
    if (t.querySelector('th')?.textContent.trim() !== 'File name') continue;
    out.fixtures = [...t.querySelectorAll('tr')].slice(1).map((r) => r.textContent.trim()).filter(Boolean);
  }
  return out;
}

/* ---------- render ---------- */
/** One settings row: label left, control right. */
const row = (label, control, hint, inline = false) => h('div', { class: `row${inline ? ' row-inline' : ''}` }, h('div', { class: 'row-label' }, label, hint && h('small', null, hint)), h('div', { class: 'row-control' }, control));

function selectRow(label, sel, onChange) {
  const el = h('select', { class: 'select', 'aria-label': label });
  const groups = new Map();
  for (const o of sel.options) {
    const m = /^\[([^\]]+)\]\s*(.*)$/.exec(o.label);
    const opt = h('option', { value: o.value }, m ? m[2] || m[1] : o.label);
    if (!m || m[1] === 'None') { el.append(opt); continue; }
    if (!groups.has(m[1])) { const g = h('optgroup', { label: m[1] }); groups.set(m[1], g); el.append(g); }
    groups.get(m[1]).append(opt);
  }
  el.value = sel.value;
  el.addEventListener('change', () => onChange(el.value, el.selectedOptions[0]?.textContent));
  return row(label, el);
}

/** "1,5-12,512": comma separates, dash means through. Checked here too, QLC+ ignores anything that is not a list. */
const CHANNEL_LIST = /^\s*(\d+(\s*-\s*\d+)?(\s*,\s*\d+(\s*-\s*\d+)?)*)?\s*$/;
function channelsRow(u) {
  const input = h('input', { class: 'field', type: 'text', value: u.channels, placeholder: '1,5-12,512', spellcheck: 'false', 'aria-label': 'Console channels', style: { width: '12em' } });
  const valid = (v) => CHANNEL_LIST.test(v) && [...v.matchAll(/\d+/g)].every((m) => Number(m[0]) >= 1 && Number(m[0]) <= 512);
  const apply = () => {
    if (!valid(input.value)) { input.setAttribute('aria-invalid', 'true'); toast('Not a channel list, use 1 to 512 like 1,5-12,512', 'error', 3200); return; }
    input.removeAttribute('aria-invalid');
    io('PASSTHROUGHCHANNELS', u.index, input.value.replace(/\s+/g, ''));
    toast(`${u.name} · console channels: ${input.value.trim() || 'none'}`, 'ok', 2200);
  };
  input.addEventListener('change', apply);
  return row('Console channels', input, 'Channels the console controls in both "Console on top" modes, like 1,5-12,512. Simple Desk parking is always above it', true);
}

function universeCard(u) {
  const names = { INPUT: 'Input', OUTPUT: 'Output', FB: 'Feedback', PROFILE: 'Input profile' };
  const rows = Object.entries(names).filter(([k]) => u.fields[k]).map(([k, label]) =>
    selectRow(label, u.fields[k], (value, text) => { io(k, u.index, value); toast(`${u.name} · ${label.toLowerCase()}: ${text}`, 'ok', 2200); }));
  const pass = createSwitch({ checked: u.passthrough, label: `Passthrough, ${u.name}`, onChange: (v) => io('PASSTHROUGH', u.index, v) });
  // DMX input priority (console on a USB-DMX input): only with a QLC+ that offers it
  const prio = u.fields.PASSTHROUGHMODE
    ? selectRow('Input priority', u.fields.PASSTHROUGHMODE, (value, text) => { io('PASSTHROUGHMODE', u.index, value); toast(`${u.name} · input priority: ${text}`, 'ok', 2200); })
    : null;
  const range = u.channels !== undefined ? channelsRow(u) : null;
  return h('section', { class: 'card' },
    h('header', { class: 'card-head' }, h('div', { class: 'st-badge' }, u.index + 1), h('h3', null, u.name)),
    h('div', { class: 'rows' }, rows, row('Passthrough', pass.el, 'Forward incoming DMX data straight to the output', true), prio, range));
}

function render(cfg) {
  root.replaceChildren();
  root.append(h('h2', { class: 'section-title' }, 'Universes'));
  if (!cfg.universes.length) root.append(h('div', { class: 'card empty-state' }, h('h2', null, 'No universes found'), h('p', null, 'The configuration page of QLC+ did not list any universe.')));
  root.append(h('div', { class: 'st-universes' }, cfg.universes.map(universeCard)));

  if (cfg.audio.AUDIOIN || cfg.audio.AUDIOOUT) {
    const rows = [];
    if (cfg.audio.AUDIOIN) rows.push(selectRow('Input device', cfg.audio.AUDIOIN, (v, t) => { qlc.send(`QLC+IO|AUDIOIN|${v}|`); toast(`Audio input: ${t}`, 'ok', 2200); }));
    if (cfg.audio.AUDIOOUT) rows.push(selectRow('Output device', cfg.audio.AUDIOOUT, (v, t) => { qlc.send(`QLC+IO|AUDIOOUT|${v}|`); toast(`Audio output: ${t}`, 'ok', 2200); }));
    root.append(h('h2', { class: 'section-title' }, 'Audio'), h('section', { class: 'card' }, h('div', { class: 'rows' }, rows)));
  }

  const projIn = h('input', { type: 'file', accept: '.qxw', hidden: true });
  projIn.addEventListener('change', () => upload('/loadProject', 'qlcprj', projIn.files[0], 'project'));
  const fixIn = h('input', { type: 'file', accept: '.qxf,.d4', hidden: true });
  fixIn.addEventListener('change', () => upload('/loadFixture', 'qlcfxi', fixIn.files[0], 'fixture'));

  root.append(
    h('h2', { class: 'section-title' }, 'Project & fixtures'),
    h('section', { class: 'card' }, h('div', { class: 'rows' },
      row('Load a project', h('span', null, h('button', { class: 'btn primary', type: 'button', onclick: () => projIn.click() }, icon('upload'), 'Choose .qxw'), projIn),
        'Replace the running workspace with a .qxw file from this device.'),
      row(h('span', null, 'User fixtures', cfg.fixtures.length ? h('ul', { class: 'st-list' }, cfg.fixtures.map((n) => h('li', null, n))) : h('small', null, 'No user fixture definitions loaded yet (.qxf / .d4).')),
        h('span', null, h('button', { class: 'btn', type: 'button', onclick: () => fixIn.click() }, icon('plus'), 'Load fixture'), fixIn)))));

  if (cfg.hasAuth) {
    root.append(h('div', { class: 'card st-auth' }, icon('link'),
      h('span', null, 'Web access passwords are managed on the original page. '), h('a', { href: '/config', class: 'btn' }, 'Open it')));
  }
}

async function upload(url, field, file, what) {
  if (!file) return;
  const fd = new FormData();
  fd.append(field, file, file.name);
  try {
    await fetch(url, { method: 'POST', body: fd });
    toast(`Loaded ${what}: ${file.name}`, 'ok');
    setTimeout(() => load(), 600);
  } catch (e) {
    toast(`Could not load ${what}: ${e.message}`, 'error');
  }
}

async function load(announce = false) {
  try {
    const r = await fetch('/config', { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    render(parseConfig(await r.text()));
    if (announce) toast('Settings refreshed', 'ok', 1500);
  } catch (e) {
    root.replaceChildren(h('div', { class: 'card empty-state' }, h('h2', null, 'Could not read the configuration'), h('p', null, `${e.message}. Make sure QLC+ is running and its web server is enabled.`),
      h('button', { class: 'btn primary', type: 'button', onclick: () => load(true) }, 'Try again')));
  }
}

load();
qlc.connect();
