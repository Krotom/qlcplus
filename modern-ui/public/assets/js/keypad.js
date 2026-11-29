// DMX keypad page: lighting-console style commands. The grammar and its safety rules are in keypad-parser.js (shared cases:
// qlcplus-patch/keypad-cases.txt, run by dev/test-keypad.mjs); this file is the page around it: keys, fixtures, sending.
import { h, icon, Qlc, mountShell, store, toast, confirmDialog, snapshotOverrides } from './core.js';
import { createSegmented } from './ui.js';
import { parseFixtures } from './qxw.js';
import { evaluate } from './keypad-parser.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'keypad', qlc });

let universe = Math.max(1, store.get('keypad.universe', 1));
let fixtures = []; // patched fixtures, see qxw.js
let fixtureSource = '';
let lastTargets = []; // absolute channels of the last command that named some (reused by e.g. "AT ZERO")
const valuesCache = {}; // universe -> [values], filled on demand for relative commands

/* ---------- fixtures ---------- */
let apiSupported = false; // true when QLC+ itself answers getFixturesList (patched build, see qlcplus-patch/)

const askApi = (request, key, timeout = 1200) => qlc.ask(request, key, timeout);

/**
 * Live fixture list straight from QLC+ (getFixturesNumber / getFixturesList, universe and address are 1-based there).
 * A stock QLC+ answers unknown calls with an empty payload, which is how we tell the builds apart.
 */
async function fetchApiFixtures() {
  const num = await askApi('getFixturesNumber', 'getFixturesNumber');
  apiSupported = !!num && num[0] !== '' && Number.isInteger(Number(num[0]));
  if (!apiSupported) return false;
  const list = (await askApi('getFixturesList', 'getFixturesList')) || [];
  const raw = [];
  for (let i = 0; i + 4 < list.length; i += 5) {
    raw.push({ id: +list[i], name: list[i + 1], universe: +list[i + 2] - 1, address: +list[i + 3] - 1, channels: +list[i + 4] });
  }
  raw.sort((a, b) => a.id - b.id);
  fixtures = raw.map((f, i) => ({ n: i + 1, manufacturer: '', model: '', mode: '', ...f }));
  fixtureSource = 'QLC+ (live)';
  paintFixtures();
  return true;
}

let loadSeq = 0; // only the most recent loadFixtures() may publish its result
async function loadFixtures() {
  const mine = ++loadSeq;
  if (await fetchApiFixtures()) return;
  if (mine !== loadSeq) return;
  try {
    const r = await fetch('/__fixtures', { cache: 'no-store' });
    if (mine !== loadSeq) return;
    if (r.ok) {
      const p = await r.json();
      if (p.fixtures?.length) { fixtures = p.fixtures; fixtureSource = p.source || 'server'; return paintFixtures(); }
    }
  } catch { /* not running behind server.js */ }
  if (mine !== loadSeq) return;
  const local = store.get('fixtures', null);
  fixtures = local?.fixtures || [];
  fixtureSource = local ? 'workspace loaded in this browser' : '';
  paintFixtures();
}

async function importWorkspace(file) {
  if (!file) return;
  const text = await file.text();
  let ok = false;
  try {
    const r = await fetch('/__fixtures', { method: 'POST', body: text });
    ok = r.ok;
  } catch { /* fall through to local parse */ }
  if (!ok) store.set('fixtures', { fixtures: parseFixtures(text) });
  await loadFixtures();
  toast(fixtures.length ? `${fixtures.length} fixtures loaded from ${file.name}` : `No fixtures found in ${file.name}`, fixtures.length ? 'ok' : 'error');
}

const fxList = h('div', { class: 'kp-fx-list list' });
const fxCount = h('span', { class: 'badge' });
const fxSource = h('div', { class: 'kp-fx-note' });
const fxFile = h('input', { type: 'file', accept: '.qxw', hidden: true });
fxFile.addEventListener('change', () => { importWorkspace(fxFile.files[0]); fxFile.value = ''; });

function paintFixtures() {
  fxCount.textContent = String(fixtures.length);
  fxSource.textContent = fixtures.length
    ? `From ${fixtureSource}. Fixture numbers follow the order they were added in QLC+.`
    : apiSupported
      ? 'QLC+ reports no fixtures yet. Add some in QLC+ and press Refresh.'
      : 'This QLC+ build does not publish its fixture list, so it is read from the workspace file. Save the workspace in QLC+, then load it here — or start server.js with --project <file.qxw> to keep it in sync. (A QLC+ built with qlcplus-patch/info-api.patch provides the list live.)';
  fxList.replaceChildren(...fixtures.map((f) => {
    const end = f.address + f.channels;
    return h('div', { class: 'kp-fx' },
      h('span', { class: 'kp-fx-n' }, f.n),
      h('span', { class: 'kp-fx-name', title: [f.manufacturer, f.model, f.mode].filter(Boolean).join(' · ') }, f.name || `Fixture ${f.n}`),
      h('span', { class: 'kp-fx-addr' }, `U${f.universe + 1} · ${f.address + 1}–${end} (${f.channels}ch)`));
  }));
}

/* ---------- UI ---------- */
const input = h('input', {
  class: 'input kp-input', type: 'text', inputmode: 'none', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
  placeholder: 'e.g. 1 OF 1 THRU 8 AT % 50', 'aria-label': 'Command',
});
const feedback = h('div', { class: 'kp-feedback', role: 'status' }, 'Type a command or use the keys, then press Enter.');
const say = (msg, kind = '') => { feedback.textContent = msg; feedback.className = `kp-feedback ${kind}`; };

/* universe for plain channel numbers (OF uses each fixture's own universe) */
const uniHost = h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } });
let uniNames = [1, 2, 3, 4].map((n) => `Universe ${n}`);
function setUniverses(names) {
  uniNames = names;
  if (universe > names.length) universe = 1;
  uniHost.replaceChildren(h('span', { class: 'toolbar-label', title: "Universe for plain channel numbers (OF uses each fixture's own universe)" }, 'Universe'));
  const pick = (v) => { universe = v; store.set('keypad.universe', universe); lastTargets = []; };
  if (names.length <= 4) {
    uniHost.append(createSegmented({ options: names.map((n, i) => ({ value: i + 1, label: String(i + 1), title: n })), value: universe, label: 'Universe', onChange: pick }).el);
  } else {
    const sel = h('select', { class: 'select', 'aria-label': 'Universe' }, names.map((n, i) => h('option', { value: i + 1 }, n)));
    sel.value = String(universe);
    sel.addEventListener('change', () => pick(parseInt(sel.value, 10)));
    uniHost.append(sel);
  }
}
setUniverses(uniNames);
fetch('/simpleDesk').then((r) => r.text()).then((html) => {
  const names = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('#universeSelect option')].map((o) => o.textContent.trim());
  if (names.length) setUniverses(names);
}).catch(() => {});
shell.tools.append(uniHost);

function compose(token) {
  const cur = input.value;
  const word = /^[A-Z]+$|^[+-]?%$/.test(token);
  const lead = word && cur.length > 0 && !/\s$/.test(cur) ? ' ' : '';
  input.value = cur + lead + token + (word ? ' ' : '');
  input.focus({ preventScroll: true });
}

/** Reads the current DMX values of a universe (needed for + / - / +% / -%). */
function fetchValues(uni) {
  return new Promise((resolve) => {
    const off = qlc.onMessage((m) => {
      if (!m.startsWith('QLC+API|getChannelsValues|')) return;
      clearTimeout(t); off();
      const p = m.split('|');
      const stride = (p.length - 2) % 4 === 0 ? 4 : 3;
      const arr = [];
      for (let i = 2; i + 1 < p.length; i += stride) arr[parseInt(p[i], 10) - 1] = parseInt(p[i + 1], 10) || 0;
      valuesCache[uni] = arr;
      resolve();
    });
    const t = setTimeout(() => { off(); resolve(); }, 1200);
    qlc.send(`QLC+API|getChannelsValues|${uni}|1|512`);
  });
}

async function send() {
  if (!qlc.isOpen) return toast('Not connected to QLC+', 'error');
  const text = input.value.trim();
  if (!text) return;
  if (apiSupported && /OF/i.test(text)) await fetchApiFixtures(); // pick up patch changes made in QLC+
  if (/[+-]/.test(text)) { // relative maths needs fresh values
    const unis = new Set([universe]);
    if (/OF/i.test(text)) fixtures.forEach((f) => unis.add(f.universe + 1));
    for (const u of unis) await fetchValues(u);
  }
  const current = (abs) => valuesCache[Math.floor((abs - 1) / 512) + 1]?.[(abs - 1) % 512] ?? 0;
  const res = evaluate(text, { universe, fixtures, current, lastTargets });
  if (res.error) return say(res.error, 'is-error');
  if (!res.changes.length) return say('Nothing to do — check the command.', 'is-error');
  lastTargets = res.targets;
  for (const [abs, v] of res.changes) qlc.send(`CH|${abs}|${v}`);
  const n = res.changes.length;
  const sample = n === 1 ? `channel ${res.changes[0][0]} = ${res.changes[0][1]}` : `${n} channels`;
  say(`Sent ${sample}: ${text}${res.notes.length ? `  (${res.notes.join('; ')})` : ''}`, res.notes.length ? '' : 'is-ok');
  input.value = '';
}

function resetChannel() {
  const n = parseInt(input.value, 10);
  if (!(n >= 1 && n <= 512)) return toast('Type a channel number (1–512) first', 'error');
  const abs = (universe - 1) * 512 + n;
  qlc.send(`QLC+API|sdResetChannel|${abs}`);
  input.value = '';
  say(`Released channel ${n}`, 'is-ok');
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
  input.value = '';
  say(`Released ${name}`, 'is-ok');
  toast(`${name} reset`, 'ok', 8000, snap.length ? { label: 'Undo', onClick: () => { snap.forEach(([abs, v]) => qlc.send(`CH|${abs}|${v}`)); say(`Restored ${snap.length} manual channel${snap.length === 1 ? "" : "s"}`, 'is-ok'); } } : null);
}

const key = (label, cls, fn, title) => h('button', { class: `kp-key ${cls || ''}`, type: 'button', title, onclick: fn }, label);
const word = (w, title) => key(w, 'is-word', () => compose(w), title);
const num = (n) => key(n, 'is-num', () => compose(n));
const pad = h('div', { class: 'kp-pad' },
  num('7'), num('8'), num('9'), word('AT', 'Sets a value for a channel or range of channels'),
  num('4'), num('5'), num('6'), word('THRU', 'Selects a range (of channels, fixtures or values)'),
  num('1'), num('2'), num('3'), word('FULL', 'Sets the maximum value (255)'),
  word('-%', 'Reduces the current values by a percentage'), num('0'), word('+%', 'Increases the current values by a percentage'), word('ZERO', 'Sets the minimum value (0)'),
  word('%', 'Enter the value as a percentage of 255: AT % 50 = 128'),
  word('OF', 'Address fixtures: <channel> OF <fixture> THRU <fixture>'),
  word('BY', 'Step within a range (every N-th)'),
  word('AND', 'Add another channel or fixture (1 AND 5 AND 9), or after AT another value: AT 50 AND 70'),
  key('Enter', 'is-enter', send, 'Send command'),
  key('Clear', 'is-clear', () => { input.value = ''; input.focus({ preventScroll: true }); }, 'Clear the command'));

input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });

const fxCard = h('section', { class: 'card' },
  h('header', { class: 'card-head' }, h('h2', null, 'Fixtures'), fxCount),
  fxSource, fxList,
  h('div', { class: 'kp-fx-actions' },
    h('button', { class: 'btn', type: 'button', onclick: () => fxFile.click() }, icon('upload'), 'Load .qxw'),
    h('button', { class: 'btn', type: 'button', onclick: () => loadFixtures().then(() => toast('Fixtures refreshed', 'ok', 1500)) }, icon('refresh'), 'Refresh'), fxFile));

const cheat = (code, text) => h('li', null, h('code', null, code), text);
shell.main.append(h('div', { class: 'kp-page' },
  h('div', { class: 'card kp-card' },
    h('label', { class: 'kp-label', for: 'kp-command' }, 'Command'),
    input, feedback, pad,
    h('div', { class: 'kp-resets' },
      h('button', { class: 'btn danger', type: 'button', onclick: resetChannel, title: 'Release the channel typed in the command box' }, 'Reset channel'),
      h('button', { class: 'btn danger', type: 'button', onclick: resetUniverse, title: 'Release every channel of the selected universe' }, 'Reset universe'))),
  h('div', { class: 'kp-side' },
    fxCard,
    h('section', { class: 'card kp-help' },
      h('header', { class: 'card-head' }, h('h2', null, 'Cheat sheet')),
      h('ul', null,
        cheat('5 AT 128', ' channel 5 to 128'),
        cheat('5 AT % 50', ' channel 5 to 50 % (= 128)'),
        cheat('1 THRU 8 AT FULL', ' channels 1–8 to 255'),
        cheat('1 THRU 8 AT 0 THRU 255', ' linear ramp across the range'),
        cheat('1 THRU 9 BY 2 AT 200', ' every second channel'),
        cheat('3 +% 20', ' raise channel 3 by 20 % of its value'),
        cheat('1 OF 1 THRU 8 AT % 50', ' channel 1 of fixtures 1–8 to 50 %'),
        cheat('1 THRU 3 OF 2 AT FULL', ' channels 1–3 of fixture 2'),
        cheat('1 AND 5 AND 9 AT FULL', ' just channels 1, 5 and 9'),
        cheat('1 AND 2 AND 3 OF 1 AT 50 AND 70', ' value list: channel 1 = 50, channel 2 = 70, and the last value repeats (channel 3 = 70)'),
        cheat('1 THRU 4 AND 9 AND 12 THRU 14 AT % 50', ' mix ranges and single channels'),
        cheat('1 OF 1 AND 3 AND 5 THRU 8 AT % 50', ' channel 1 of fixtures 1, 3 and 5–8'),
        cheat('AT ZERO', ' re-use the target of the last command'))))));
input.id = 'kp-command';

qlc.addEventListener('open', loadFixtures);
loadFixtures(); // before the socket is up this shows the .qxw-based list, if any
qlc.connect();
