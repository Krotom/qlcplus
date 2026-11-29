// Shared plumbing: DOM helper, icons, theme, toasts, popovers, QLC+ websocket and the app shell.

export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** Tiny hyperscript helper: h('div', {class:'x', onclick}, child, ...) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val;
      }
    }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
}

/* ------------------------------------------------------------------ icons */
const ICONS = {
  play: '<path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l11-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  prev: '<circle cx="12" cy="12" r="9"/><path d="M13.5 8.5 10 12l3.5 3.5"/>',
  next: '<circle cx="12" cy="12" r="9"/><path d="m10.5 8.5 3.5 3.5-3.5 3.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevL: '<path d="m14.5 6-6 6 6 6"/>',
  chevR: '<path d="m9.5 6 6 6-6 6"/>',
  chevU: '<path d="m6 14.5 6-6 6 6"/>',
  chevD: '<path d="m6 9.5 6 6 6-6"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  fixture: '<path d="M9.5 19.5h5M10.5 22h3"/><path d="M12 2.8a6 6 0 0 0-3.7 10.7c.7.6 1.2 1.4 1.2 2.4v.6h5v-.6c0-1 .5-1.8 1.2-2.4A6 6 0 0 0 12 2.8z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.7M12 16.6v.1"/>',
  blackout: '<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z"/>',
  stopall: '<path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z"/><rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" stroke="none"/>',
  control: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  sliders: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="14" r="2" fill="var(--panel)"/><circle cx="12" cy="8" r="2" fill="var(--panel)"/><circle cx="18" cy="15" r="2" fill="var(--panel)"/>',
  keypad: '<g fill="currentColor" stroke="none"><circle cx="6" cy="6" r="1.7"/><circle cx="12" cy="6" r="1.7"/><circle cx="18" cy="6" r="1.7"/><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/><circle cx="6" cy="18" r="1.7"/><circle cx="12" cy="18" r="1.7"/><circle cx="18" cy="18" r="1.7"/></g>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  moon: '<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z"/>',
  auto: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
  upload: '<path d="M12 16V4.5M7 9l5-5 5 5M4.5 19.5h15"/>',
  refresh: '<path d="M20 11.5a8 8 0 1 0-2.4 5.9M20 4.5v7h-7"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7"/>',
  // function types (cue list)
  scene: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
  chaser: '<path d="M4 12a8 8 0 0 1 13.6-5.7L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.6 5.7L4 15.3M4 20v-4.7h4.7"/>',
  efx: '<path d="M2.5 12c2.4-7 4-7 6 0s3.6 7 6 0 3.6-7 7 0"/>',
  collection: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
  script: '<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.3 6l-2.6 12"/>',
  rgbmatrix: '<g fill="currentColor" stroke="none"><rect x="4" y="4" width="4.6" height="4.6" rx="1"/><rect x="9.7" y="4" width="4.6" height="4.6" rx="1"/><rect x="15.4" y="4" width="4.6" height="4.6" rx="1"/><rect x="4" y="9.7" width="4.6" height="4.6" rx="1"/><rect x="9.7" y="9.7" width="4.6" height="4.6" rx="1"/><rect x="15.4" y="9.7" width="4.6" height="4.6" rx="1"/><rect x="4" y="15.4" width="4.6" height="4.6" rx="1"/><rect x="9.7" y="15.4" width="4.6" height="4.6" rx="1"/><rect x="15.4" y="15.4" width="4.6" height="4.6" rx="1"/></g>',
  show: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>',
  sequence: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1" fill="currentColor"/><circle cx="4.8" cy="12" r="1.1" fill="currentColor"/><circle cx="4.8" cy="17.5" r="1.1" fill="currentColor"/>',
  audio: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  video: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m10.5 9.5 4 2.5-4 2.5z" fill="currentColor"/>',
  fn: '<circle cx="12" cy="12" r="8"/>',
  // DMX channel groups (simple desk)
  intensity: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>',
  colorwheel: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12V3.5M12 12l7.4 4.2M12 12l-7.4 4.2"/>',
  gobo: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="6.8" r="1" fill="currentColor"/><circle cx="12" cy="17.2" r="1" fill="currentColor"/><circle cx="6.8" cy="12" r="1" fill="currentColor"/><circle cx="17.2" cy="12" r="1" fill="currentColor"/>',
  speed: '<path d="M4.5 17a8 8 0 1 1 15 0"/><path d="m12 13.5 4-4.5"/><circle cx="12" cy="14" r="1.2" fill="currentColor"/>',
  pan: '<path d="M3.5 12h17M7 8.5 3.5 12 7 15.5M17 8.5l3.5 3.5-3.5 3.5"/>',
  tilt: '<path d="M12 3.5v17M8.5 7 12 3.5 15.5 7M8.5 17l3.5 3.5 3.5-3.5"/>',
  shutter: '<circle cx="12" cy="12" r="8.5"/><path d="m12 3.5 4 7M20.2 8.5 12.5 9.5M18.5 17l-4.3-6.5M7 18.5l4-7M3.8 15.5l7.7-1M5.5 7l4.3 6.5"/>',
  prism: '<path d="M12 4 20.5 19h-17z"/><path d="M12 4v15"/>',
  beam: '<path d="M10 4h4l6 16H4z"/><path d="M12 9v6"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  configure: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/>',
  zero: '<circle cx="12" cy="12" r="7.5"/><path d="M9.5 14.5l5-5"/>',
  mute: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4z"/><path d="m16.5 9.5 5 5M21.5 9.5l-5 5"/>',
  solo: '<circle cx="12" cy="12" r="3"/><path d="M4 12a8 8 0 0 1 16 0M4 12a8 8 0 0 0 16 0"/>',
  clear: '<path d="M5 12.5 9.5 17 19 7.5"/><path d="M3 20h18"/>',
  other: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
};

/** Returns an <svg> element for an icon name. */
export function icon(name, extraClass = '') {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<svg class="i ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.other}</svg>`;
  return wrap.firstChild;
}
export const iconHTML = (name, extraClass = '') => icon(name, extraClass).outerHTML;

/* ------------------------------------------------------------------ theme */
const THEME_KEY = 'qlc.theme';
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

export function getThemePref() {
  try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch { return 'auto'; }
}
export function applyTheme(pref = getThemePref()) {
  const resolved = pref === 'auto' ? (mq && mq.matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = resolved;
}
export function setThemePref(pref) {
  try { localStorage.setItem(THEME_KEY, pref); } catch { /* storage unavailable */ }
  applyTheme(pref);
}
if (mq) mq.addEventListener('change', () => getThemePref() === 'auto' && applyTheme());
applyTheme();

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('qlc.' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('qlc.' + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

/* ------------------------------------------------------------------ toast & popover */
let toastHost;
/**
 * Short message at the bottom right. `action` ({ label, onClick }) adds a button, e.g. Undo.
 * Returns a function that dismisses the toast early.
 */
export function toast(message, kind = '', ms = 3800, action = null) {
  if (!toastHost) toastHost = document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const t = h('div', { class: 'toast ' + kind }, h('span', null, message));
  const close = () => t.remove();
  if (action) t.append(h('button', { type: 'button', onclick: () => { close(); action.onClick(); } }, action.label));
  toastHost.append(t);
  setTimeout(close, ms);
  return close;
}

/** Modal confirmation that names the exact object. Resolves true / false. */
export function confirmDialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const done = (v) => { document.removeEventListener('keydown', onKey, true); scrim.remove(); prev?.focus?.(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(false); } };
    const ok = h('button', { class: `btn ${danger ? 'danger solid' : 'primary'}`, type: 'button', onclick: () => done(true) }, confirm);
    const scrim = h('div', { class: 'scrim', onclick: (e) => { if (e.target === scrim) done(false); } },
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', null, title), h('p', null, body),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, cancel), ok)));
    document.body.append(scrim);
    document.addEventListener('keydown', onKey, true);
    ok.focus();
  });
}

let openPop = null;
export function closePopover() {
  if (!openPop) return;
  openPop.el.remove();
  document.removeEventListener('pointerdown', openPop.onDown, true);
  document.removeEventListener('keydown', openPop.onKey, true);
  openPop.anchor?.setAttribute('aria-expanded', 'false');
  openPop = null;
}
/** Opens `content` in a floating panel next to `anchor` (screen space, so it never gets clipped or scaled). */
export function openPopover(anchor, content, { onClose } = {}) {
  closePopover();
  const el = h('div', { class: 'popover' }, content);
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  const pr = el.getBoundingClientRect();
  const left = clamp(r.left, 8, window.innerWidth - pr.width - 8);
  const below = r.bottom + 6 + pr.height <= window.innerHeight - 8;
  el.style.left = `${left}px`;
  el.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - pr.height - 6)}px`;
  const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) { closePopover(); onClose?.(); } };
  const onKey = (e) => { if (e.key === 'Escape') { closePopover(); onClose?.(); } };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('keydown', onKey, true);
  anchor.setAttribute('aria-expanded', 'true');
  openPop = { el, anchor, onDown, onKey };
  return el;
}

/* ------------------------------------------------------------------ QLC+ connection */
/**
 * Thin wrapper around the QLC+ websocket (/qlcplusWS) with automatic reconnect.
 * Messages are plain strings, fields separated by "|".
 * Events: 'open', 'close', 'status' (detail: 'connecting'|'connected'|'offline'), 'message' (detail: string)
 */
export class Qlc extends EventTarget {
  constructor(path = '/qlcplusWS') {
    super();
    this.path = path;
    this.ws = null;
    this.status = 'connecting';
    this.retry = 0;
    this.handlers = new Set();
  }

  get isOpen() { return !!this.ws && this.ws.readyState === 1; }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.#setStatus('connecting');
    let ws;
    try { ws = new WebSocket(`${proto}://${location.host}${this.path}`); } catch { return this.#scheduleRetry(); }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.#setStatus('connected');
      this.dispatchEvent(new Event('open'));
    };
    ws.onmessage = (ev) => {
      const data = String(ev.data);
      this.dispatchEvent(new CustomEvent('message', { detail: data }));
      for (const fn of this.handlers) fn(data);
    };
    ws.onclose = () => {
      this.#setStatus('offline');
      this.dispatchEvent(new Event('close'));
      this.#scheduleRetry();
    };
    ws.onerror = () => ws.close();
  }

  /** Subscribe to every incoming message. Returns an unsubscribe function. */
  onMessage(fn) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  send(msg) {
    if (!this.isOpen) return false;
    this.ws.send(msg);
    return true;
  }

  /**
   * One request/reply round trip over the API ("QLC+API|<request>" -> "QLC+API|<key>|<payload>").
   * Replies carry no id, so requests on one connection are queued. Resolves to the payload fields, or null on timeout.
   */
  ask(request, key, timeout = 1500) {
    const run = () => new Promise((resolve) => {
      if (!this.isOpen) return resolve(null);
      const off = this.onMessage((m) => {
        const p = m.split('|');
        if (p[0] === 'QLC+API' && p[1] === key) { clearTimeout(t); off(); resolve(p.slice(2)); }
      });
      const t = setTimeout(() => { off(); resolve(null); }, timeout);
      this.send(`QLC+API|${request}`);
    });
    this.queue = (this.queue || Promise.resolve()).then(run, run);
    return this.queue;
  }

  #scheduleRetry() {
    const delay = Math.min(1000 * 1.6 ** this.retry++, 6000);
    setTimeout(() => this.connect(), delay);
  }

  #setStatus(s) {
    if (this.status === s) return;
    this.status = s;
    this.dispatchEvent(new CustomEvent('status', { detail: s }));
  }
}

/* ------------------------------------------------------------------ shell */
const NAV = [
  { id: 'control', href: 'index.html', label: 'Control', icon: 'control' },
  { id: 'fixtures', href: 'fixtures.html', label: 'Fixtures', icon: 'fixture' },
  { id: 'desk', href: 'desk.html', label: 'Simple Desk', icon: 'sliders' },
  { id: 'keypad', href: 'keypad.html', label: 'Keypad', icon: 'keypad' },
  { id: 'functions', href: 'functions.html', label: 'Functions', icon: 'chaser' },
  { id: 'settings', href: 'settings.html', label: 'Settings', icon: 'settings' },
];

const THEME_CYCLE = { auto: 'light', light: 'dark', dark: 'auto' };
const THEME_ICON = { auto: 'auto', light: 'sun', dark: 'moon' };

/**
 * The same shell on every page (DESIGN.md): top bar (brand, nav, global controls, theme, status), connection banner,
 * a page toolbar row, and the scrolling <main>. Pages only fill the toolbar slots and main.
 *   const shell = mountShell({ page: 'desk', qlc });
 *   shell.tools.append(...)     left side of the toolbar
 *   shell.toolsEnd.append(...)  right side of the toolbar
 *   shell.global.append(...)    right side of the top bar, before theme and status (use sparingly)
 */
export function mountShell({ page, qlc, wide = false }) {
  const app = document.getElementById('app');

  const sub = h('div', { class: 'brand-sub' }, 'Q Light Controller Plus');
  const brand = h('a', { class: 'brand', href: 'index.html', 'aria-label': 'QLC+ home' }, h('div', { class: 'brand-mark', 'aria-hidden': 'true' }, 'Q+'),
    h('div', { class: 'brand-text' }, h('div', { class: 'brand-title' }, 'QLC+'), sub));

  const nav = h('nav', { class: 'nav', 'aria-label': 'Sections' },
    NAV.map((n) => h('a', { href: n.href, title: n.label, class: n.id === page ? 'active' : '', 'aria-current': n.id === page ? 'page' : null }, icon(n.icon), h('span', null, n.label))));

  const global = h('div', { class: 'global' });
  const statusText = h('span', { class: 'status-text' }, 'Connecting…');
  const pill = h('div', { class: 'status-pill connecting', role: 'status', title: 'Connecting…' }, h('span', { class: 'status-dot' }), statusText);

  const themeBtn = h('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Change theme' });
  const paintTheme = () => {
    const pref = getThemePref();
    themeBtn.replaceChildren(icon(THEME_ICON[pref]));
    themeBtn.title = `Theme: ${pref} (click to change)`;
  };
  themeBtn.addEventListener('click', () => { setThemePref(THEME_CYCLE[getThemePref()]); paintTheme(); });
  paintTheme();

  const header = h('header', { class: 'topbar' }, brand, nav, h('div', { class: 'topbar-spacer' }), global, themeBtn, pill);

  const banner = h('div', { class: 'banner', hidden: true, role: 'alert' });
  const tools = h('div', { class: 'toolbar-start' });
  const toolsEnd = h('div', { class: 'toolbar-end' });
  const toolbar = h('div', { class: `toolbar${wide ? ' wide' : ''}`, role: 'toolbar' }, tools, toolsEnd);
  const main = h('main', { class: 'main' });
  app.replaceChildren(header, banner, toolbar, main);

  const labels = { connected: 'Connected', connecting: 'Connecting…', offline: 'Offline' };
  async function explainOffline() {
    try {
      const r = await fetch('/__status', { cache: 'no-store' });
      const st = await r.json();
      if (!st.reachable) {
        banner.textContent = `Can't reach QLC+ at ${st.upstream}. Start the QLC+ web server — this page will reconnect automatically.`;
        banner.hidden = false;
        return;
      }
    } catch { /* not running behind server.js */ }
    banner.textContent = 'Connection to QLC+ lost. Trying to reconnect…';
    banner.hidden = false;
  }

  qlc?.addEventListener('status', (e) => {
    const st = e.detail;
    pill.className = `status-pill ${st}`;
    pill.title = labels[st];
    statusText.textContent = labels[st];
    if (st === 'connected') banner.hidden = true;
    else if (st === 'offline') explainOffline();
  });

  // Surface QLC+ alert messages (e.g. "ALERT|text") as toasts on every page.
  qlc?.onMessage((m) => { if (m.startsWith('ALERT|')) toast(m.slice(6), 'error', 7000); });

  /* Command palette sources: pages register extra commands with shell.addCommands(() => [{ section, label, hint, icon, keywords, shortcut, run }]) */
  const commandSources = [];
  const shell = { header, main, toolbar, tools, toolsEnd, global, banner, center: tools, right: toolsEnd, commandSources, addCommands: (src) => commandSources.push(src), setSubtitle: (t) => { sub.textContent = t; } };

  // Blackout / Stop all strip, command palette and shortcut help come from shell-extras.js (loaded after the page has built its UI)
  import('./shell-extras.js').then((x) => {
    shell.safety = x.installSafety(shell, qlc);
    shell.palette = x.installPalette(shell, qlc, page, shell.safety);
  }).catch((e) => console.error('shell extras', e));

  return shell;
}

/** Manual values of a whole universe, so a reset can be undone: [[absolute channel, value], ...] */
export function snapshotOverrides(qlc, uni) {
  // replies carry no id; the whole-universe answer is the one with 512 channels (the page poll asks for fewer)
  return new Promise((resolve) => {
    const off = qlc.onMessage((m) => {
      if (!m.startsWith('QLC+API|getChannelsValues|')) return;
      const p = m.split('|').slice(2);
      const stride = p.length % 4 === 0 ? 4 : 3;
      if (p.length / stride < 512) return;
      clearTimeout(t); off(); resolve(parseSnapshot(uni, p));
    });
    const t = setTimeout(() => { off(); resolve([]); }, 2500);
    qlc.send(`QLC+API|getChannelsValues|${uni}|1|512`);
  });
}
function parseSnapshot(uni, p) {
  const stride = p.length % 4 === 0 ? 4 : 3;
  const out = [];
  for (let i = 0; i + 1 < p.length; i += stride) {
    const ch = parseInt(p[i], 10), v = parseInt(p[i + 1], 10) || 0;
    const overridden = stride === 4 ? p[i + 3] === '1' || p[i + 3] === 'true' : v > 0;
    if (overridden) out.push([(uni - 1) * 512 + ch, v]);
  }
  return out;
}

/* ------------------------------------------------------------------ misc helpers */
/** Fetch app name/version once, from vc.json (the only JSON endpoint QLC+ offers). */
export async function fetchAppInfo() {
  try {
    const r = await fetch(`/vc.json?ts=${Date.now()}`, { cache: 'no-store' });
    const j = await r.json();
    return j.app || null;
  } catch { return null; }
}

/** Throttle a function to at most one call per animation frame (keeps the latest args). */
export function perFrame(fn) {
  let pending = null;
  return (...args) => {
    const first = pending === null;
    pending = args;
    if (first) requestAnimationFrame(() => { const a = pending; pending = null; fn(...a); });
  };
}

export const THEME_BOOT = `(function(){try{var p=localStorage.getItem('qlc.theme')||'auto';var l=p==='light'||(p==='auto'&&matchMedia('(prefers-color-scheme: light)').matches);document.documentElement.dataset.theme=l?'light':'dark'}catch(e){}})()`;
