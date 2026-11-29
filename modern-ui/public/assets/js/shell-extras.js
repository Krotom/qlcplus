// Shell extras that every page gets (loaded by mountShell): the Blackout / Stop all safety strip,
// the command palette (Ctrl+K or /) and the keyboard-shortcut help (?).
//
//   QLC+API|getBlackout             -> 0|1                      (patched QLC+, see qlcplus-patch/)
//   QLC+API|setBlackout|0|1         -> 0|1, and every client gets QLC+API|getBlackout|<state>
//   QLC+API|stopAllFunctions        -> ok
// On a stock QLC+ the first two answer with an empty payload: Blackout is then disabled, and Stop all falls back to
// stopping every running function one by one (setFunctionStatus), which every build supports.
import { h, icon, clamp, getThemePref, setThemePref, toast } from './core.js';

const PAGES = [
  { id: 'control', href: 'index.html', label: 'Control', icon: 'control', key: 'c', hint: 'Virtual console' },
  { id: 'fixtures', href: 'fixtures.html', label: 'Fixtures', icon: 'fixture', key: 'f', hint: 'Patch and live channels' },
  { id: 'desk', href: 'desk.html', label: 'Simple Desk', icon: 'sliders', key: 'd', hint: 'One fader per DMX channel' },
  { id: 'keypad', href: 'keypad.html', label: 'Keypad', icon: 'keypad', key: 'k', hint: 'Console-style commands' },
  { id: 'functions', href: 'functions.html', label: 'Functions', icon: 'chaser', key: 'u', hint: 'Start and stop functions' },
  { id: 'settings', href: 'settings.html', label: 'Settings', icon: 'settings', key: 's', hint: 'Universes, audio, project' },
];

const isTyping = (t) => !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/* ------------------------------------------------------------------ safety strip */
export function installSafety(shell, qlc) {
  let blackout = false;
  let blackoutSupported = null; // null = not known yet

  const bo = h('button', { class: 'btn safety-btn', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Blackout', disabled: true }, icon('blackout'), h('span', { class: 'safety-label' }, 'Blackout'));
  const stop = h('button', { class: 'btn safety-btn danger', type: 'button', 'aria-label': 'Stop all functions', 'data-tip': 'Stop every running function', onclick: () => stopAll() }, icon('stopall'), h('span', { class: 'safety-label' }, 'Stop all'));
  const strip = h('div', { class: 'safety', role: 'group', 'aria-label': 'Output safety' }, bo, stop);
  shell.global.before(strip);

  const paint = () => {
    bo.classList.toggle('is-on', blackout);
    bo.setAttribute('aria-pressed', String(blackout));
    bo.disabled = blackoutSupported !== true;
    bo.dataset.tip = blackoutSupported === false ? 'Needs the patched QLC+ (qlcplus-patch)' : blackout ? 'Blackout is ON: click to restore the output' : 'Cut all DMX output';
    bo.querySelector('.safety-label').textContent = blackout ? 'Blackout on' : 'Blackout';
    document.documentElement.classList.toggle('is-blackout', blackout);
  };

  async function setBlackout(on) {
    if (blackoutSupported !== true) return;
    const r = await qlc.ask(`setBlackout|${on ? 1 : 0}`, 'setBlackout');
    if (r && (r[0] === '0' || r[0] === '1')) { blackout = r[0] === '1'; paint(); }
  }
  bo.addEventListener('click', () => setBlackout(!blackout));

  async function stopAll() {
    const r = await qlc.ask('stopAllFunctions', 'stopAllFunctions');
    if (r && r[0] === 'ok') { toast('All functions stopped', 'ok', 2500); return; }
    // stock QLC+: stop them one by one
    const list = (await qlc.ask('getFunctionsList', 'getFunctionsList', 4000)) || [];
    let n = 0;
    for (let i = 0; i + 1 < list.length; i += 2) {
      const s = await qlc.ask(`getFunctionStatus|${list[i]}`, 'getFunctionStatus');
      if (s && s[0] === 'Running') { qlc.send(`QLC+API|setFunctionStatus|${list[i]}|0`); n++; }
    }
    toast(n ? `Stopped ${n} function${n === 1 ? '' : 's'}` : 'No function was running', 'ok', 2500);
  }

  async function probe() {
    const r = await qlc.ask('getBlackout', 'getBlackout');
    blackoutSupported = !!r && (r[0] === '0' || r[0] === '1');
    if (blackoutSupported) blackout = r[0] === '1';
    paint();
  }
  qlc.addEventListener('open', probe);
  if (qlc.isOpen) probe();
  qlc.onMessage((m) => {
    if (!m.startsWith('QLC+API|getBlackout|')) return;
    const v = m.split('|')[2];
    if (v === '0' || v === '1') { blackoutSupported = true; blackout = v === '1'; paint(); }
  });
  paint();

  return { get blackout() { return blackout; }, get supported() { return blackoutSupported === true; }, setBlackout, stopAll };
}

/* ------------------------------------------------------------------ command palette */
const score = (text, q) => {
  const t = text.toLowerCase();
  if (!q) return 1;
  let s = 0;
  for (const part of q.split(/\s+/).filter(Boolean)) {
    const i = t.indexOf(part);
    if (i < 0) return 0;
    s += i === 0 ? 4 : t[i - 1] === ' ' || t[i - 1] === ':' ? 3 : 1;
  }
  return s;
};

export function installPalette(shell, qlc, page, safety) {
  let scrim = null;
  let active = 0;
  let shown = [];
  let all = [];
  let token = 0;

  const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']];

  const baseCommands = () => [
    ...PAGES.filter((p) => p.id !== page).map((p) => ({ section: 'Go to', label: p.label, hint: p.hint, icon: p.icon, shortcut: `g ${p.key}`, keywords: `page open ${p.id}`, run: () => { location.href = p.href; } })),
    { section: 'Output', label: safety.blackout ? 'Blackout off' : 'Blackout on', hint: safety.supported ? 'Cut or restore all DMX output' : 'Needs the patched QLC+', icon: 'blackout', keywords: 'dark kill output', disabled: !safety.supported, run: () => safety.setBlackout(!safety.blackout) },
    { section: 'Output', label: 'Stop all functions', hint: 'Stop every running function', icon: 'stopall', keywords: 'halt kill', run: () => safety.stopAll() },
    ...THEMES.filter(([v]) => v !== getThemePref()).map(([v, l]) => ({ section: 'Appearance', label: `Theme: ${l}`, hint: `Use the ${l.toLowerCase()} theme`, icon: v === 'dark' ? 'moon' : v === 'light' ? 'sun' : 'auto', keywords: 'colour color appearance', run: () => { setThemePref(v); } })),
    { section: 'Help', label: 'Keyboard shortcuts', hint: 'Show every shortcut', icon: 'help', shortcut: '?', keywords: 'keys help', run: () => openHelp() },
  ];

  async function dataCommands(mine) {
    const out = [];
    const fx = await qlc.ask('getFixturesList', 'getFixturesList', 1500);
    if (fx && fx.length >= 5) {
      for (let i = 0; i + 4 < fx.length; i += 5) {
        const id = fx[i];
        out.push({ section: 'Fixtures', label: fx[i + 1], hint: `U${fx[i + 2]} · ${fx[i + 3]}–${+fx[i + 3] + +fx[i + 4] - 1}`, icon: 'fixture', keywords: 'fixture patch', run: () => { location.href = `fixtures.html#${id}`; } });
      }
    }
    const fn = await qlc.ask('getFunctionsList', 'getFunctionsList', 3000);
    if (fn) {
      for (let i = 0; i + 1 < fn.length; i += 2) {
        const id = fn[i];
        const cmd = { section: 'Functions', label: fn[i + 1], hint: 'Start or stop', icon: 'fn', keywords: 'function run play toggle', fid: id, running: false, run: () => { qlc.send(`QLC+API|setFunctionStatus|${id}|${cmd.running ? 0 : 1}`); toast(`${cmd.running ? 'Stopped' : 'Started'} ${fn[i + 1]}`, 'ok', 1800); } };
        out.push(cmd);
      }
    }
    if (mine !== token) return out;
    // types and running state, filled in while the palette is open
    (async () => {
      for (const c of out.filter((x) => x.fid)) {
        if (mine !== token) return;
        const t = await qlc.ask(`getFunctionType|${c.fid}`, 'getFunctionType', 800);
        const s = await qlc.ask(`getFunctionStatus|${c.fid}`, 'getFunctionStatus', 800);
        if (t) { c.icon = t[0].toLowerCase() === 'rgbmatrix' ? 'rgbmatrix' : t[0].toLowerCase(); c.type = t[0]; }
        c.running = !!s && s[0] === 'Running';
        c.hint = `${c.type || 'Function'} · ${c.running ? 'running, click to stop' : 'stopped, click to start'}`;
        if (mine === token && scrim) render();
      }
    })();
    return out;
  }

  const input = h('input', { class: 'pal-input', type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list', autocomplete: 'off', spellcheck: 'false', placeholder: 'Type a page, function, fixture or action…', 'aria-label': 'Command palette' });
  const list = h('div', { class: 'pal-list', id: 'pal-list', role: 'listbox' });
  const foot = h('div', { class: 'pal-foot' }, h('span', null, h('kbd', null, '↑'), h('kbd', null, '↓'), ' move'), h('span', null, h('kbd', null, 'Enter'), ' run'), h('span', null, h('kbd', null, 'Esc'), ' close'));

  function render() {
    const q = input.value.trim().toLowerCase();
    shown = all.map((c) => ({ c, s: score(`${c.label} ${c.section} ${c.keywords || ''}`, q) + (score(c.label, q) ? 2 : 0) })).filter((x) => x.s > 0);
    if (q) shown.sort((a, b) => b.s - a.s); // with a query: best match first, otherwise keep the grouped order
    shown = shown.map((x) => x.c).slice(0, 60);
    active = clamp(active, 0, Math.max(0, shown.length - 1));
    const nodes = [];
    let section = '';
    shown.forEach((c, i) => {
      if (!q && c.section !== section) { section = c.section; nodes.push(h('div', { class: 'pal-section', role: 'presentation' }, section)); }
      const row = h('div', { class: `pal-item${i === active ? ' is-active' : ''}${c.disabled ? ' is-disabled' : ''}`, role: 'option', 'aria-selected': String(i === active), 'data-i': i,
        onpointermove: () => { if (active !== i) { active = i; paintActive(); } },
        onclick: () => run(c) },
      icon(c.icon || 'other'), h('span', { class: 'pal-label' }, c.label), q ? h('span', { class: 'pal-tag' }, c.section) : null, h('span', { class: 'pal-hint' }, c.hint || ''), c.shortcut ? h('span', { class: 'pal-key' }, c.shortcut) : null);
      nodes.push(row);
    });
    if (!shown.length) nodes.push(h('div', { class: 'pal-empty' }, 'Nothing matches. Try a page, function or fixture name.'));
    list.replaceChildren(...nodes);
    input.setAttribute('aria-activedescendant', '');
    list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }
  function paintActive() {
    list.querySelectorAll('.pal-item').forEach((el) => {
      const on = Number(el.dataset.i) === active;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }
  function run(c) {
    if (!c || c.disabled) return;
    close();
    try { c.run(); } catch (e) { console.error(e); }
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, shown.length); paintActive(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + shown.length) % Math.max(1, shown.length); paintActive(); }
    else if (e.key === 'Home') { e.preventDefault(); active = 0; paintActive(); }
    else if (e.key === 'End') { e.preventDefault(); active = Math.max(0, shown.length - 1); paintActive(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(shown[active]); }
  }

  async function open() {
    if (scrim) return;
    closeHelp();
    const mine = ++token;
    const prev = document.activeElement;
    input.value = '';
    active = 0;
    const local = [];
    for (const src of shell.commandSources) { try { local.push(...(await src())); } catch (e) { console.error(e); } }
    all = [...local, ...baseCommands()];
    scrim = h('div', { class: 'scrim pal-scrim', onclick: (e) => { if (e.target === scrim) close(); } },
      h('div', { class: 'pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Command palette' }, h('div', { class: 'pal-head' }, icon('search'), input), list, foot));
    scrim._prev = prev;
    document.body.append(scrim);
    input.addEventListener('keydown', onKey);
    input.addEventListener('input', () => { active = 0; render(); });
    render();
    input.focus();
    dataCommands(mine).then((d) => { if (mine === token && scrim) { all = [...all, ...d]; render(); } });
  }
  function close() {
    if (!scrim) return;
    token++;
    scrim._prev?.focus?.();
    scrim.remove();
    scrim = null;
    input.removeEventListener('keydown', onKey);
  }

  /* ---- help ---- */
  let help = null;
  const row = (keys, text) => h('div', { class: 'help-row' }, h('span', { class: 'help-keys' }, ...keys.flatMap((k, i) => (i ? [h('span', null, ' then '), h('kbd', null, k)] : [h('kbd', null, k)]))), h('span', null, text));
  function openHelp() {
    if (help) return;
    close();
    help = h('div', { class: 'scrim', onclick: (e) => { if (e.target === help) closeHelp(); } },
      h('div', { class: 'dialog help', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Keyboard shortcuts' },
        h('h2', null, 'Keyboard shortcuts'),
        h('div', { class: 'help-body' },
          h('div', { class: 'help-group' }, h('h3', null, 'Anywhere'),
            row(['Ctrl+K'], 'Command palette (also /)'), row(['?'], 'This help'), row(['Esc'], 'Close the palette, a dialog or an editor'),
            ...PAGES.map((p) => row(['g', p.key], `Go to ${p.label}`))),
          h('div', { class: 'help-group' }, h('h3', null, 'Editing a value'),
            row(['Enter'], 'Commit (click or F2 starts editing)'), row(['Esc'], 'Cancel'),
            h('h3', null, 'XY pad'), row(['← ↑ → ↓'], 'Move (Shift = 10×, floor mode 1 m)'), row(['PageUp'], 'Raise the floor target'), row(['PageDown'], 'Lower the floor target'),
            h('h3', null, 'Fixtures'), row(['Space'], 'Select or deselect the focused fixture'), row(['Enter'], 'Expand or collapse it'))),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn primary', type: 'button', onclick: () => closeHelp() }, 'Close'))));
    document.body.append(help);
    help.querySelector('button')?.focus();
  }
  function closeHelp() { help?.remove(); help = null; }

  /* ---- global keys ---- */
  let chord = 0;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && help) { e.preventDefault(); closeHelp(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); scrim ? close() : open(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTyping(e.target) || scrim || document.querySelector('.scrim')) return;
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); openHelp(); return; }
    if (e.key === '/') { e.preventDefault(); open(); return; }
    if (chord && Date.now() - chord < 1200) {
      chord = 0;
      const p = PAGES.find((x) => x.key === e.key.toLowerCase());
      if (p && p.id !== page) { e.preventDefault(); location.href = p.href; }
      return;
    }
    if (e.key.toLowerCase() === 'g') chord = Date.now();
  });

  return { open, close, openHelp };
}
