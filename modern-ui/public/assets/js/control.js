// Control page: the Virtual Console.
import { h, icon, Qlc, mountShell, store, toast } from './core.js';
import { createSegmented } from './ui.js';
import { VirtualConsole } from './vc.js';

const qlc = new Qlc();
const shell = mountShell({ page: 'control', qlc, wide: true });
shell.main.classList.add('no-scroll');

const vc = new VirtualConsole({
  send: (m) => qlc.send(m),
  onPage: (i) => paintTabs(i),
});
shell.main.append(vc.el);

let exact = store.get('exactColors', false);
let loaded = false;
let poll = null;

/* ---------- toolbar: pages | zoom, colours, reload, load project ---------- */
const tabs = h('div', { class: 'seg scroll', role: 'tablist', 'aria-label': 'Virtual console pages' });

const zoomModes = [{ value: 'fit', label: 'Fit', title: 'Fit the whole page to the screen' }, { value: 'width', label: 'Width', title: 'Fit the page width' }, { value: '1', label: '100%', title: 'Actual size' }];
const zoom = createSegmented({
  options: zoomModes, value: store.get('zoom', 'fit'), label: 'Zoom',
  onChange: (v) => { store.set('zoom', v); vc.setZoom(v === '1' ? 1 : v); },
});
vc.setZoom(zoom.get() === '1' ? 1 : zoom.get());

const colorBtn = h('button', { class: 'btn icon', type: 'button', 'aria-label': 'Colour mode', 'data-tip': '' }, icon('sun'));
const paintColorBtn = () => {
  colorBtn.dataset.tip = exact ? 'Exact project colours (click for theme colours)' : 'Theme colours for default greys (click for exact project colours)';
  colorBtn.setAttribute('aria-pressed', String(exact));
  colorBtn.classList.toggle('is-on', exact);
};
colorBtn.addEventListener('click', () => { exact = !exact; store.set('exactColors', exact); paintColorBtn(); fetchVC(); });
paintColorBtn();

const reloadBtn = h('button', { class: 'btn icon', type: 'button', 'data-tip': 'Reload virtual console', 'aria-label': 'Reload virtual console', onclick: () => fetchVC(true) }, icon('refresh'));
const fileInput = h('input', { type: 'file', accept: '.qxw', hidden: true });
const loadBtn = h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, icon('upload'), h('span', { class: 'hide-sm' }, 'Load project'));
fileInput.addEventListener('change', () => { if (fileInput.files[0]) uploadProject(fileInput.files[0]); fileInput.value = ''; });

shell.tools.append(tabs);
shell.toolsEnd.append(zoom.el, colorBtn, reloadBtn, loadBtn, fileInput);

/* ---------- global output controls: Mute all / Clear (only with a mute-capable QLC+) ---------- */
const muteAllBtn = h('button', { class: 'btn danger', type: 'button', 'aria-label': 'Mute all widgets', 'aria-pressed': 'false', 'data-tip': 'Cut the output of every widget', onclick: () => vc.muteAll(!vc.muteSummary().allMuted) }, icon('mute'), h('span', { class: 'hide-sm' }, 'Mute all'));
const clearBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'Clear mute and solo', 'data-tip': 'Unmute and unsolo everything', onclick: () => vc.muteAll(false) }, icon('clear'), h('span', { class: 'hide-sm' }, 'Clear'));
const zeroBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'Set to zero on mute', 'aria-pressed': 'false', 'data-tip': 'When a widget is muted, set the channels it holds to 0 (XY pads: pan and tilt)', onclick: () => vc.setZeroOnMute(!vc.zeroOnMute) }, icon('zero'), h('span', { class: 'hide-sm' }, 'Zero on mute'));
const muteGroup = h('div', { class: 'global', role: 'group', 'aria-label': 'Widget output', hidden: true }, muteAllBtn, clearBtn, zeroBtn);
shell.global.append(muteGroup);

vc.onMuteChange = () => {
  muteGroup.hidden = !vc.supportsMute;
  const s = vc.muteSummary();
  muteAllBtn.classList.toggle('is-on', s.allMuted);
  muteAllBtn.setAttribute('aria-pressed', String(s.allMuted));
  clearBtn.disabled = s.muted === 0 && s.solo === 0;
  zeroBtn.classList.toggle('is-on', !!vc.zeroOnMute);
  zeroBtn.setAttribute('aria-pressed', String(!!vc.zeroOnMute));
  clearBtn.title = s.muted || s.solo ? `${s.muted} muted, ${s.solo} solo, ${s.silenced} silenced` : '';
};

/* ---------- command palette entries of this page ---------- */
shell.addCommands(() => [
  ...vc.pages.map((p, i) => ({ section: 'Virtual console', label: `Page: ${p.caption || `Page ${i + 1}`}`, hint: i === vc.selected ? 'current page' : 'Switch to this page', icon: 'control', keywords: 'vc page tab', run: () => { vc.selectPage(i); qlc.send(`VC_PAGE|${i}`); paintTabs(i); } })),
  ...(vc.supportsMute ? [
    { section: 'Virtual console', label: 'Mute all widgets', hint: 'Cut the output of every widget', icon: 'mute', keywords: 'silence cut', run: () => vc.muteAll(true) },
    { section: 'Virtual console', label: 'Toggle: set channels to zero on mute', hint: 'A muted widget writes 0 to the channels it holds', icon: 'zero', keywords: 'mute zero release pan tilt', run: () => vc.setZeroOnMute(!vc.zeroOnMute) },
    { section: 'Virtual console', label: 'Clear all mute and solo', hint: 'Unmute and unsolo everything', icon: 'clear', keywords: 'unmute unsolo reset', run: () => vc.muteAll(false) },
  ] : []),
  ...[['fit', 'Fit the page to the screen'], ['width', 'Fit the page width'], ['1', 'Actual size (100%)']].map(([v, l]) => ({ section: 'Virtual console', label: `Zoom: ${l}`, icon: 'fit', keywords: 'scale size', run: () => { zoom.set(v); store.set('zoom', v); vc.setZoom(v === '1' ? 1 : v); } })),
  { section: 'Virtual console', label: 'Reload the virtual console', icon: 'refresh', run: () => fetchVC(true) },
]);

function paintTabs(active = vc.selected) {
  tabs.replaceChildren(...vc.pages.map((p, i) => h('button', {
    type: 'button', role: 'tab', class: i === active ? 'active' : '', 'aria-selected': String(i === active),
    onclick: () => { vc.selectPage(i); qlc.send(`VC_PAGE|${i}`); paintTabs(i); },
  }, p.caption || `Page ${i + 1}`)));
  tabs.hidden = vc.pages.length < 2;
}

/* ---------- project data ---------- */
async function fetchVC(announce = false) {
  try {
    const r = await fetch(`/vc.json?ts=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    vc.load(data, { exact });
    paintTabs();
    const app = data.app;
    if (app) shell.setSubtitle(`${app.name || 'QLC+'} ${app.version || ''}`.trim());
    if (announce) toast('Virtual console reloaded', 'ok', 1800);
  } catch (e) {
    console.error('vc.json', e);
    if (announce) toast(`Could not read the virtual console (${e.message})`, 'error');
  }
}

async function uploadProject(file) {
  const fd = new FormData();
  fd.append('qlcprj', file, file.name);
  toast(`Loading ${file.name}…`);
  try {
    await fetch('/loadProject', { method: 'POST', body: fd });
  } catch (e) {
    toast(`Upload failed: ${e.message}`, 'error');
    return;
  }
  loaded = false;
  startPolling();
  setTimeout(() => fetchVC(), 800);
}

function startPolling() {
  clearInterval(poll);
  poll = setInterval(() => qlc.send('QLC+API|isProjectLoaded'), 1500);
}

qlc.addEventListener('open', () => {
  fetchVC();
  loaded = false;
  startPolling();
});
qlc.addEventListener('close', () => clearInterval(poll));

qlc.onMessage((msg) => {
  if (msg.startsWith('QLC+API|')) {
    if (msg === 'QLC+API|isProjectLoaded|true' && !loaded) {
      loaded = true;
      clearInterval(poll);
      fetchVC();
    }
    return;
  }
  vc.handle(msg);
});

qlc.connect();
