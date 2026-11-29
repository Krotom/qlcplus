// Virtual Console renderer. Widgets are described by /vc.json and kept live over the websocket.
//
// Outgoing:  "<id>|<value>"  or  "<id>|<COMMAND>|<args...>"      Incoming: same shape (state updates).
// Output mute / solo (DESIGN.md): "<id>|WIDGET_MUTE|0|1", "<id>|WIDGET_SOLO|0|1", "VC_MUTE_ALL|0|1"; incoming "<id>|WIDGET_STATE|<muted>|<solo>|<silenced>".
import { h, icon, clamp, openPopover, closePopover } from './core.js';
import { createFader, createKnob, createDualRange, makeEditable } from './ui.js';

export const VC_TYPE = {
  Button: 1, Slider: 2, XYPad: 3, Frame: 4, SoloFrame: 5, Speed: 6, CueList: 7,
  Label: 8, AudioTriggers: 9, Animation: 10, Clock: 11,
};
const MATRIX_VIS = { Fader: 1, Label: 2, PresetCombo: 4, Color1: 8, Color2: 16, Color3: 32, Color4: 64, Color5: 128 };
const SPEED_VIS = { PlusMinus: 1, Dial: 2, Tap: 4, Hours: 8, Minutes: 16, Seconds: 32, Milliseconds: 64, Multipliers: 128, Apply: 256, Beats: 512, XPad: 1024 };
const SPEED_LABELS = ['', '', '1/16', '1/8', '1/4', '1/2', '1', '2', '4', '8', '16'];
const FN_ICONS = { Scene: 'scene', Chaser: 'chaser', EFX: 'efx', Collection: 'collection', Script: 'script', RGBMatrix: 'rgbmatrix', Show: 'show', Sequence: 'sequence', Audio: 'audio', Video: 'video' };
const PRESET_ICONS = { Position: 'xypad', EFX: 'efx', Scene: 'scene', FixtureGroup: 'collection' };

/* ------------------------------------------------------------------ colour + formatting helpers */
function parseHex(c) {
  if (typeof c !== 'string') return null;
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function saturation([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}
const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Colours saved in a project are mostly the default greys; those take the theme instead (unless "exact" mode). */
function projectColor(c, exact) {
  const rgb = parseHex(c);
  if (!rgb) return null;
  if (exact) return c;
  return saturation(rgb) < 0.14 ? null : c;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
function fmtTenths(ms) {
  const t = Math.max(0, parseInt(ms, 10) || 0);
  const tenths = Math.floor(t / 100) % 10;
  return `${fmtClock(Math.floor(t / 1000))}.${tenths}`;
}
function splitMs(v) {
  let r = Math.max(0, parseInt(v, 10) || 0);
  const hours = Math.floor(r / 3600000); r -= hours * 3600000;
  const minutes = Math.floor(r / 60000); r -= minutes * 60000;
  const seconds = Math.floor(r / 1000); r -= seconds * 1000;
  return { hours, minutes, seconds, ms: r };
}
/** Same formatting QLC+ uses for step times (e.g. "1m30s", "250ms", "∞"). */
function timeStr(value) {
  if (value === 0) return '0';
  if (value === -2) return '∞';
  let rem = value, out = '';
  const hr = Math.floor(rem / 3600000); rem -= hr * 3600000;
  const mi = Math.floor(rem / 60000); rem -= mi * 60000;
  const se = Math.floor(rem / 1000); rem -= se * 1000;
  if (hr) out += `${hr}h`;
  if (mi) out += `${hr ? String(mi).padStart(2, '0') : mi}m`;
  if (se) out += `${mi ? String(se).padStart(2, '0') : se}s`;
  if (rem) out += out && rem < 10 ? `00${rem}ms` : out && rem < 100 ? `0${rem}ms` : `${rem}ms`;
  return out;
}
/** Least-squares BPM estimate from tap intervals (port of QLC+'s algorithm). */
function bpmFromTaps(history) {
  const hist = history.slice(-16);
  const sorted = [...hist].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  let n = 1, tx = 0, ty = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const iv of hist) {
    n++; tx += Math.floor((median / 2 + iv) / median); ty += iv;
    sx += tx; sy += ty; sxx += tx * tx; sxy += tx * ty;
  }
  return (n * sxy - sx * sy) / (n * sxx - sx * sx);
}
const isOn = (v) => v === '1' || v === 'true' || v === true;

/* ------------------------------------------------------------------ VC */
export class VirtualConsole {
  /**
   * @param {object} o
   * @param {Function} o.send   (message:string) => void
   * @param {Function} o.onPage (index:number) => void   user switched page
   */
  constructor({ send, onPage }) {
    this.send = send;
    this.onPage = onPage;
    this.widgets = new Map();
    this.parentOf = new Map(); // widget id -> parent frame id (top-level widgets have none)
    this.supportsMute = false; // the server reports muted/solo/silenced (patched QLC+)
    this.onMuteChange = null;
    this.pages = [];
    this.selected = 0;
    this.exact = false;

    this.canvasHost = h('div', { class: 'vc-canvas-host' });
    this.sizer = h('div', { class: 'vc-sizer' }, this.canvasHost);
    this.el = h('div', { class: 'vc-viewport' }, this.sizer);
    this.zoom = 'fit';
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.el);
  }

  cmd(id, name, ...args) { this.send([id, name, ...args].join('|')); }
  value(id, v) { this.send(`${id}|${v}`); }

  /* ----- page / zoom handling ----- */
  setZoom(mode) { this.zoom = mode; this.layout(); }

  layout() {
    const page = this.pages[this.selected];
    const canvas = this.canvasHost.querySelector(`.vc-page[data-index="${this.selected}"]`);
    if (!page || !canvas) return;
    const w = page.geometry?.w || 1920, h2 = page.geometry?.h || 1080;
    const cs = getComputedStyle(this.el);
    const aw = this.el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = this.el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let s = 1;
    if (this.zoom === 'fit') s = Math.min(aw / w, ah / h2);
    else if (this.zoom === 'width') s = aw / w;
    s = clamp(s, 0.05, 4);
    this.sizer.style.width = `${w * s}px`;
    this.sizer.style.height = `${h2 * s}px`;
    this.canvasHost.style.transform = `scale(${s})`;
    this.canvasHost.style.width = `${w}px`;
    this.canvasHost.style.height = `${h2}px`;
    this.scale = s;
    this.el.classList.toggle('is-fit', this.zoom === 'fit');
  }

  selectPage(i) {
    this.selected = i;
    this.canvasHost.querySelectorAll('.vc-page').forEach((p) => { p.hidden = Number(p.dataset.index) !== i; });
    this.layout();
  }

  /* ----- build ----- */
  load(vc, { exact = false } = {}) {
    this.exact = exact;
    this.widgets.clear();
    this.parentOf.clear();
    this.pages = vc.pages || [];
    const anyKey = (ws) => ws.some((w) => 'muted' in w || anyKey(w.children || []));
    this.supportsMute = this.pages.some((p) => anyKey(p.children || []));
    this.canvasHost.replaceChildren();
    this.pages.forEach((page, idx) => {
      const g = page.geometry || { w: 1920, h: 1080 };
      const pe = h('div', { class: 'vc-page', 'data-index': idx, style: { width: `${g.w}px`, height: `${g.h}px` } });
      const bg = projectColor(page.bgColor, exact);
      if (bg) pe.style.background = bg;
      if (page.bgImage) {
        pe.style.backgroundImage = `url("${page.bgImage}")`;
        pe.classList.add('has-image');
      }
      if (parseHex(page.fgColor) && exact) pe.style.color = page.fgColor;
      (page.children || []).forEach((c) => pe.append(this.build(c)));
      if (!(page.children || []).length) {
        pe.append(h('div', { class: 'vc-empty' }, h('strong', null, 'This page has no widgets'), h('span', null, 'Add buttons, sliders and more in QLC+ and reload the project.')));
      }
      this.canvasHost.append(pe);
    });
    this.selectPage(clamp(vc.selectedPage || 0, 0, Math.max(0, this.pages.length - 1)));
    this.zeroOnMute = !!vc.zeroOnMute;
    if (this.supportsMute) this.recompute(false);
    this.onMuteChange?.();
  }

  build(w) {
    let made;
    switch (w.typeId) {
      case VC_TYPE.Button: made = this.button(w); break;
      case VC_TYPE.Label: made = this.label(w); break;
      case VC_TYPE.Slider: made = this.slider(w); break;
      case VC_TYPE.XYPad: made = this.xypad(w); break;
      case VC_TYPE.AudioTriggers: made = this.audio(w); break;
      case VC_TYPE.Animation: made = this.matrix(w); break;
      case VC_TYPE.Speed: made = this.speed(w); break;
      case VC_TYPE.Clock: made = this.clock(w); break;
      case VC_TYPE.CueList: made = this.cuelist(w); break;
      case VC_TYPE.Frame: made = this.frame(w, false); break;
      case VC_TYPE.SoloFrame: made = this.frame(w, true); break;
      default: made = { el: h('div', { class: 'vc-unknown' }, w.caption || w.type || 'Widget') };
    }
    const inner = made.el;
    inner.classList.add('vc-inner');
    const el = h('div', { class: 'vc-widget' }, inner);
    el.dataset.id = w.id;
    el.dataset.page = w.page ?? 0;
    const g = w.geometry || { x: 0, y: 0, w: 100, h: 100 };
    Object.assign(el.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
    if (w.disabled) el.classList.add('is-disabled');
    if (w.visible === false) el.hidden = true;
    this.applyLook(el, w);
    const entry = { ...made, data: w, el, inner };
    this.widgets.set(w.id, entry);
    if (this.supportsMute) this.addMuteControls(entry, g);
    return el;
  }

  /* ----- output mute / solo ----- */
  addMuteControls(entry, g) {
    const w = entry.data;
    w.muted = !!w.muted; w.solo = !!w.solo; w.silenced = !!w.silenced;
    const name = w.caption || w.type || 'widget';
    entry.mBtn = h('button', { class: 'w-btn m', type: 'button', 'aria-label': `Mute ${name}`, onclick: () => this.setMuted(w.id, !w.muted) }, 'M');
    entry.sBtn = h('button', { class: 'w-btn s', type: 'button', 'aria-label': `Solo ${name}`, onclick: () => this.setSolo(w.id, !w.solo) }, 'S');
    const small = (g.w || 100) < 100 || (g.h || 100) < 60;
    entry.el.append(h('div', { class: `w-ctl${small ? ' sm' : ''}` }, entry.mBtn, entry.sBtn));
    this.paintMute(entry);
  }

  paintMute(entry) {
    if (!entry.mBtn) return;
    const w = entry.data;
    entry.el.classList.toggle('is-silenced', !!w.silenced);
    entry.mBtn.classList.toggle('on', !!w.muted);
    entry.mBtn.classList.toggle('cause', !!w.silenced && !w.muted);
    entry.sBtn.classList.toggle('on', !!w.solo);
    entry.mBtn.setAttribute('aria-pressed', String(!!w.muted));
    entry.sBtn.setAttribute('aria-pressed', String(!!w.solo));
    entry.mBtn.title = w.muted ? 'Muted: output cut (click to unmute)' : w.silenced ? 'Silenced by a muted parent frame or by another widget\'s solo (click to mute this one too)' : 'Mute: cut this widget\'s output';
    entry.sBtn.title = w.solo ? 'Solo on (click to release)' : 'Solo: silence every other widget';
  }

  /** The silencing rule (DESIGN.md), applied locally so the UI reacts before the server echoes. */
  recompute(announce = true) {
    const up = (id) => { const out = []; for (let c = id; c !== undefined; c = this.parentOf.get(c)) out.push(c); return out; };
    const kids = new Map();
    for (const [id, p] of this.parentOf) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(id); }
    const soloBelow = (id) => (kids.get(id) || []).some((c) => this.widgets.get(c)?.data.solo || soloBelow(c));
    const anySolo = [...this.widgets.values()].some((e) => e.data.solo);
    for (const [id, e] of this.widgets) {
      const chain = up(id).map((i) => this.widgets.get(i)?.data).filter(Boolean);
      const mutedEff = chain.some((d) => d.muted);
      const lives = chain.some((d) => d.solo) || soloBelow(id);
      e.data.silenced = mutedEff || (anySolo && !lives);
      this.paintMute(e);
    }
    if (announce) this.onMuteChange?.();
  }

  setMuted(id, on) {
    const e = this.widgets.get(id);
    if (!e) return;
    e.data.muted = !!on;
    this.cmd(id, 'WIDGET_MUTE', on ? 1 : 0);
    this.recompute();
  }

  setSolo(id, on) {
    const e = this.widgets.get(id);
    if (!e) return;
    e.data.solo = !!on;
    this.cmd(id, 'WIDGET_SOLO', on ? 1 : 0);
    this.recompute();
  }

  /** `true` mutes every widget; `false` clears every mute and solo flag. */
  muteAll(on) {
    for (const e of this.widgets.values()) { e.data.muted = !!on; if (!on) e.data.solo = false; }
    this.send(`VC_MUTE_ALL|${on ? 1 : 0}`);
    this.recompute();
  }

  /** A muted widget writes 0 to the channels it holds (XY pad pan / tilt, level slider channels...) instead of just stopping. */
  setZeroOnMute(on) {
    this.zeroOnMute = !!on;
    this.send(`VC_ZERO_ON_MUTE|${on ? 1 : 0}`);
    this.onMuteChange?.();
  }

  muteSummary() {
    let muted = 0, solo = 0, silenced = 0;
    for (const e of this.widgets.values()) { if (e.data.muted) muted++; if (e.data.solo) solo++; if (e.data.silenced) silenced++; }
    return { total: this.widgets.size, muted, solo, silenced, allMuted: this.widgets.size > 0 && muted === this.widgets.size };
  }

  /** Frame enable switch (disabled = dimmed, no hatch). */
  setDisabled(id, d) {
    const e = this.widgets.get(id);
    if (!e) return;
    e.el.classList.toggle('is-disabled', d);
    e.data.disabled = d;
    e.onDisabled?.(d);
  }

  applyLook(el, w) {
    const bg = projectColor(w.bgColor, this.exact);
    const fg = projectColor(w.fgColor, this.exact) || (this.exact ? w.fgColor : null);
    if (bg) {
      el.style.setProperty('--w-bg', bg);
      el.classList.add('has-color');
      const rgb = parseHex(bg);
      if (rgb && !fg) el.style.color = luminance(rgb) > 0.6 ? '#10131a' : '#fff';
    }
    if (fg) el.style.color = fg;
    if (w.bgImage) {
      el.style.backgroundImage = `url("${w.bgImage}")`;
      el.classList.add('has-image');
    }
    const f = w.font;
    if (f) {
      if (f.family) el.style.fontFamily = `"${f.family}", "Arial Narrow", var(--font)`;
      if (f.pixelSize > 0) el.style.fontSize = `${f.pixelSize}px`;
      else if (f.pointSize > 0) el.style.fontSize = `${f.pointSize}pt`;
      if (f.bold) el.style.fontWeight = '700';
      if (f.italic) el.style.fontStyle = 'italic';
    }
  }

  /* ----- incoming messages ----- */
  handle(raw) {
    const m = raw.split('|');
    if (m[0] === 'VC_ZERO_ON_MUTE') { this.zeroOnMute = isOn(m[1]); this.onMuteChange?.(); return; }
    if (m[0] === 'VC_PAGE') { this.selectPage(parseInt(m[1], 10) || 0); this.onPage?.(this.selected, true); return; }
    const id = parseInt(m[0], 10);
    if (Number.isNaN(id)) return;
    const w = this.widgets.get(id);
    if (!w) return;
    const cmd = m[1];
    const args = m.slice(2);
    switch (cmd) {
      case 'BUTTON_DISABLE': case 'SLIDER_DISABLE': case 'LABEL_DISABLE': case 'FRAME_DISABLE':
      case 'CUE_DISABLE': case 'CLOCK_DISABLE': case 'WIDGET_DISABLE': {
        this.setDisabled(id, isOn(args[0]));
        return;
      }
      case 'WIDGET_STATE': {
        w.data.muted = isOn(args[0]); w.data.solo = isOn(args[1]); w.data.silenced = isOn(args[2]);
        this.paintMute(w);
        this.onMuteChange?.();
        return;
      }
      case 'WIDGET_VISIBLE':
        w.data.visible = isOn(args[0]);
        w.el.hidden = !w.data.visible;
        return;
      default:
        w.onMessage?.(cmd, args);
    }
  }

  /* ================================================================== widgets */
  button(w) {
    const action = w.actionType ?? 0;
    const flash = action === 1;
    const glyph = { 1: 'bolt', 2: 'blackout', 3: 'stopall' }[action];
    const el = h('button', { class: 'vc-button', type: 'button', 'data-action': action },
      glyph && h('span', { class: 'vc-button-icon' }, icon(glyph)),
      h('span', { class: 'vc-button-label' }, w.caption || ''));
    let active = false;

    const set = (s) => {
      const v = parseInt(s, 10);
      active = v === 255 || v === 2;
      el.classList.toggle('state-active', active);
      el.classList.toggle('state-monitoring', v === 127 || v === 1);
      el.setAttribute('aria-pressed', active);
      w.state = v;
    };
    if (flash) {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.value(w.id, 255); });
      const up = (e) => { e.preventDefault(); this.value(w.id, 0); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); this.value(w.id, 255); } });
      el.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.value(w.id, 0); } });
    } else {
      el.addEventListener('click', () => this.value(w.id, action === 0 || action === 2 ? (active ? 0 : 255) : 255));
    }
    set(w.state);
    return { el, onMessage: (c, a) => { if (c === 'BUTTON') set(a[0]); } };
  }

  label(w) {
    return { el: h('div', { class: 'vc-label' }, w.caption || '') };
  }

  slider(w) {
    const min = w.rangeLow ?? 0, max = w.rangeHigh ?? 255;
    const knob = w.widgetStyle === 'Knob';
    const tone = w.sliderMode === 'Submaster' ? 'sub' : w.sliderMode === 'GrandMaster' ? 'master' : '';
    const el = h('div', { class: `vc-slider${knob ? ' is-knob' : ''}` });
    const valueEl = h('div', { class: 'slider-value' });
    const pctMode = w.valueDisplay === 'Percentage';
    const fmtVal = (v) => (pctMode ? `${Math.round((v / 255) * 100)}%` : String(v));
    let value = w.value ?? min;
    const editor = makeEditable(valueEl, {
      get: () => (pctMode ? Math.round((value / 255) * 100) : value),
      display: () => fmtVal(value),
      label: `${w.caption || 'Slider'} value`,
      parse: (raw) => { const n = parseFloat(raw); if (Number.isNaN(n)) return undefined; return pctMode ? clamp(Math.round((n / 100) * 255), min, max) : clamp(Math.round(n), min, max); },
      onCommit: (v) => { control.set(v); send(v); },
    });
    const showVal = () => { if (!editor.editing) editor.show(); };

    const send = (v) => { value = v; w.value = v; showVal(); this.value(w.id, v); widgetRef.updateCng?.(v); };
    let control;
    if (knob) {
      control = createKnob({ min, max, value, size: 96, label: w.caption || 'Slider', onInput: send });
      control.el.style.setProperty('--c', tone === 'sub' ? 'var(--live)' : tone === 'master' ? 'var(--cut)' : 'var(--accent)');
    } else {
      control = createFader({ min, max, value, inverted: !!w.inverted, tone, label: w.caption || 'Slider', onInput: send });
    }
    showVal(value);
    const track = h('div', { class: 'slider-track' }, control.el);
    const caption = h('div', { class: 'slider-caption' }, w.caption || '');
    const controls = h('div', { class: 'slider-controls' });

    let resetBtn = null;
    if (w.monitor) {
      resetBtn = h('button', { class: `slider-btn${w.isOverriding ? ' is-overriding' : ''}`, type: 'button', title: 'Reset override', 'aria-label': 'Reset override', onclick: () => this.cmd(w.id, 'SLIDER_OVERRIDE', 0) }, icon('x'));
      controls.append(resetBtn);
    }

    const widgetRef = {};
    // Click & Go: quick presets (gobos, colours...) or a colour picker.
    const presets = Array.isArray(w.cngPresets) ? w.cngPresets : [];
    if (w.clickAndGoType === 'Preset' && presets.length) {
      const usable = presets.filter((p) => {
        const lo = parseInt(p.min, 10), hi = parseInt(p.max, 10);
        return !Number.isNaN(lo) && !Number.isNaN(hi) && !(hi < min || lo > max);
      });
      if (usable.length) {
        const swatch = (p) => {
          if (p.color1 && p.color2) return h('span', { class: 'cng-swatch', style: { background: `linear-gradient(90deg, ${p.color1} 50%, ${p.color2} 50%)` } });
          if (p.color1) return h('span', { class: 'cng-swatch', style: { background: p.color1 } });
          if (p.resource) return h('span', { class: 'cng-swatch is-res' }, h('img', { src: p.resource, alt: '' }));
          return h('span', { class: 'cng-swatch' }, '•');
        };
        const preview = h('span', { class: 'cng-preview' });
        const btn = h('button', { class: 'slider-btn', type: 'button', title: 'Click & Go', 'aria-label': 'Click & Go', 'aria-haspopup': 'true' }, preview);
        const activeFor = (v) => usable.find((p) => v >= parseInt(p.min, 10) && v <= parseInt(p.max, 10));
        widgetRef.updateCng = (v) => {
          const a = activeFor(v);
          preview.replaceChildren(a ? swatch(a) : icon('chevD'));
          btn.title = a?.name || 'Click & Go';
        };
        btn.addEventListener('click', () => {
          const list = h('div', { class: 'cng-list' }, usable.map((p) => {
            const lo = parseInt(p.min, 10);
            const val = Number.isNaN(parseInt(p.value, 10)) ? lo : parseInt(p.value, 10);
            return h('button', {
              class: `cng-item${activeFor(value) === p ? ' is-active' : ''}`, type: 'button',
              onclick: () => { this.cmd(w.id, 'CNG_PRESET', val); value = val; w.value = val; control.set(val); showVal(val); widgetRef.updateCng(val); closePopover(); },
            }, swatch(p), h('span', null, p.name || `${p.min}-${p.max}`));
          }));
          openPopover(btn, list);
        });
        controls.append(btn);
        widgetRef.updateCng(value);
      }
    } else if (w.clickAndGoType === 'Colors') {
      const norm = (c, d = '#000000') => (parseHex(c) ? c.toLowerCase() : d);
      const input = h('input', { type: 'color', class: 'cng-color', value: norm(w.cngPrimaryColor), 'aria-label': 'Click & Go colour' });
      input.addEventListener('input', () => { w.cngPrimaryColor = input.value; w.cngSecondaryColor = '#000000'; this.cmd(w.id, 'CNG_COLORS', input.value, '#000000'); });
      controls.append(h('label', { class: 'slider-btn', title: 'Click & Go colours' }, input));
      widgetRef.setColors = (c) => { input.value = norm(c, input.value); };
    }

    const hasControls = controls.children.length > 0;
    el.append(valueEl, track, caption);
    if (hasControls) el.append(controls);

    Object.assign(widgetRef, {
      el,
      onMessage: (cmd, a) => {
        if (cmd === 'SLIDER') {
          const v = parseInt(a[0], 10);
          if (Number.isNaN(v)) return;
          value = v; w.value = v;
          if (!control.dragging) control.set(v);
          showVal(v);
          widgetRef.updateCng?.(v);
        } else if (cmd === 'SLIDER_OVERRIDE') {
          const on = isOn(a[0]);
          resetBtn?.classList.toggle('is-overriding', on);
          w.isOverriding = on;
        } else if (cmd === 'CNG_COLORS') {
          w.cngPrimaryColor = a[0] || '';
          widgetRef.setColors?.(a[0]);
        }
      },
    });
    return widgetRef;
  }

  xypad(w) {
    const el = h('div', { class: 'vc-xypad' });
    const area = h('div', { class: 'xy-area', tabindex: 0, role: 'application', 'aria-label': `${w.caption || 'XY pad'} - drag to position` });
    const win = h('div', { class: 'xy-window' });
    const handle = h('div', { class: 'xy-handle' });

    /* Floor control (QLC+ 5 "Floor control" option of the XY pad): the pad is the stage floor seen from above - x grows to the right, z towards
       the audience (bottom edge) - and the right-hand fader sets the height of the point the fixtures aim at. Sizes and the target are in metres. */
    const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
    const fl = {
      on: !!w.floorControl,
      sx: num(w.floorSize?.x, 10), sz: num(w.floorSize?.z, 10),
      hMax: num(w.floorHeightMax, 20), step: num(w.floorHeightStep, 0.5),
      x: num(w.floorPosition?.x, 0), y: num(w.floorPosition?.y, 0), z: num(w.floorPosition?.z, 0),
    };
    const floorGrid = h('div', { class: 'xy-floor-grid', 'aria-hidden': 'true' });
    const frontEdge = h('div', { class: 'xy-front', 'aria-hidden': 'true' });
    // keep-out zones (metres on the stage floor): hatched, the aiming point cannot enter them
    const zoneLayer = h('div', { class: 'xy-zones', 'aria-hidden': 'true' });
    const ring = h('div', { class: 'xy-floor-ring' });
    const cursor = h('div', { class: 'xy-floor-cursor', 'aria-hidden': 'true' }, h('i', { class: 'xy-floor-hair-h' }), h('i', { class: 'xy-floor-hair-v' }), ring, h('b', { class: 'xy-floor-dot' }));
    const readout = h('div', { class: 'xy-floor-readout', 'aria-live': 'off' });
    area.append(h('div', { class: 'xy-grid' }), floorGrid, zoneLayer, win, frontEdge, cursor, readout, handle);

    const range = () => {
      const hr = w.horizontalRange || { min: 0, max: 255 }, vr = w.verticalRange || { min: 0, max: 255 };
      const a = (v, d) => clamp(parseFloat(v ?? d), 0, 255);
      const hMin = a(hr.min, 0), hMax = a(hr.max, 255), vMin = a(vr.min, 0), vMax = a(vr.max, 255);
      return { hMin: Math.min(hMin, hMax), hMax: Math.max(hMin, hMax), vMin: Math.min(vMin, vMax), vMax: Math.max(vMin, vMax) };
    };

    let pos = { x: 0, y: 0 };
    let dragging = false;
    const xs = createFader({ orientation: 'h', min: 0, max: 255, label: 'X', tone: 'cyan', onInput: () => push(xs.get(), 255 - ys.get()) });
    const ys = createFader({ orientation: 'v', min: 0, max: 255, label: 'Y', tone: 'cyan', onInput: () => push(xs.get(), 255 - ys.get()) });
    const rangeH = createDualRange({ orientation: 'h', label: 'Horizontal limit', onInput: (lo, hi) => sendRange('h', lo, hi) });
    const rangeV = createDualRange({ orientation: 'v', label: 'Vertical limit', onInput: (lo, hi) => sendRange('v', lo, hi) });
    const heightFader = createFader({ orientation: 'v', min: 0, max: fl.hMax, step: fl.step, label: 'Target height', tone: 'cyan', onInput: (v) => pushFloor(fl.x, v, fl.z) });
    const heightLabel = h('span', { class: 'xy-height-label' });
    const heightCol = h('div', { class: 'xy-height' }, heightLabel, heightFader.el);

    const paintWindow = () => {
      const r = range();
      win.style.left = `${(r.hMin / 255) * 100}%`;
      win.style.top = `${(r.vMin / 255) * 100}%`;
      win.style.width = `${((r.hMax - r.hMin) / 255) * 100}%`;
      win.style.height = `${((r.vMax - r.vMin) / 255) * 100}%`;
      win.hidden = !(r.hMin > 0 || r.hMax < 255 || r.vMin > 0 || r.vMax < 255);
      rangeH.set(r.hMin, r.hMax);
      rangeV.set(r.vMin, r.vMax);
    };
    const setHandle = (x, y) => {
      const r = range();
      const cx = clamp(x, r.hMin, r.hMax), cy = clamp(y, r.vMin, r.vMax);
      handle.style.left = `${(cx / 255) * 100}%`;
      handle.style.top = `${(cy / 255) * 100}%`;
      xs.set(cx);
      ys.set(255 - cy);
      pos = { x: cx, y: cy };
    };
    const push = (x, y) => { setHandle(x, y); this.cmd(w.id, 'XYPAD', pos.x.toFixed(2), pos.y.toFixed(2)); };

    /* ---- floor mode ---- */
    const paintZones = () => {
      zoneLayer.replaceChildren(...(Array.isArray(w.floorZones) ? w.floorZones : []).map((z) => {
        const x0 = num(z.x0, 0), x1 = num(z.x1, 0), z0 = num(z.z0, 0), z1 = num(z.z1, 0);
        return h('i', { class: 'xy-zone', style: { left: `${(x0 / fl.sx) * 100}%`, top: `${(z0 / fl.sz) * 100}%`, width: `${((x1 - x0) / fl.sx) * 100}%`, height: `${((z1 - z0) / fl.sz) * 100}%` } });
      }));
    };
    const paintFloorGrid = () => {
      // one line per metre, brighter every 5 m (every 10 m / 50 m on a very large stage, to keep the line count sane)
      const unit = Math.max(fl.sx, fl.sz) > 100 ? 10 : 1;
      const lines = [];
      for (let m = 0; m <= fl.sx; m += unit) lines.push(`<line class="${m % (5 * unit) === 0 ? 'major' : ''}" x1="${m}" y1="0" x2="${m}" y2="${fl.sz}"/>`);
      for (let m = 0; m <= fl.sz; m += unit) lines.push(`<line class="${m % (5 * unit) === 0 ? 'major' : ''}" x1="0" y1="${m}" x2="${fl.sx}" y2="${m}"/>`);
      floorGrid.innerHTML = `<svg viewBox="0 0 ${fl.sx} ${fl.sz}" preserveAspectRatio="none" width="100%" height="100%">${lines.join('')}</svg>`;
    };
    // the reachable part of the stage (the range limits, mapped onto the stage size), in metres
    const floorArea = () => {
      const r = range();
      return { x0: (r.hMin / 255) * fl.sx, x1: (r.hMax / 255) * fl.sx, z0: (r.vMin / 255) * fl.sz, z1: (r.vMax / 255) * fl.sz };
    };
    const setFloor = (x, y, z) => {
      const a = floorArea();
      fl.x = clamp(x, a.x0, a.x1);
      fl.y = clamp(y, 0, fl.hMax);
      fl.z = clamp(z, a.z0, a.z1);
      cursor.style.left = `${fl.sx > 0 ? (fl.x / fl.sx) * 100 : 0}%`;
      cursor.style.top = `${fl.sz > 0 ? (fl.z / fl.sz) * 100 : 0}%`;
      ring.style.setProperty('--grow', fl.hMax > 0 ? 0.5 + (0.5 * fl.y) / fl.hMax : 0.5); // the marker grows with the target height
      ring.style.opacity = fl.y > 0 ? '0.9' : '0';
      readout.textContent = `X: ${fl.x.toFixed(1)}m  Z: ${fl.z.toFixed(1)}m  H: ${fl.y.toFixed(1)}m`;
      heightLabel.textContent = `${fl.y.toFixed(1)}m`;
      heightFader.set(fl.y);
    };
    const pushFloor = (x, y, z) => { setFloor(x, y, z); this.cmd(w.id, 'XYPAD_FLOOR', fl.x.toFixed(2), fl.y.toFixed(2), fl.z.toFixed(2)); };
    const applyMode = () => {
      el.classList.toggle('is-floor', fl.on);
      area.setAttribute('aria-label', `${w.caption || 'XY pad'} - ${fl.on ? 'drag to aim at a point on the stage floor' : 'drag to position'}`);
      paintWindow();
      if (fl.on) { paintFloorGrid(); paintZones(); setFloor(fl.x, fl.y, fl.z); } else setHandle(pos.x, pos.y);
    };

    const fromEvent = (ev) => {
      const rc = area.getBoundingClientRect();
      const fx = (ev.clientX - rc.left) / rc.width, fy = (ev.clientY - rc.top) / rc.height;
      if (fl.on) pushFloor(fx * fl.sx, fl.y, fy * fl.sz);
      else push(fx * 255, fy * 255);
    };
    area.addEventListener('pointerdown', (ev) => { ev.preventDefault(); area.setPointerCapture(ev.pointerId); dragging = true; area.focus({ preventScroll: true }); fromEvent(ev); });
    area.addEventListener('pointermove', (ev) => { if (dragging) fromEvent(ev); });
    area.addEventListener('pointerup', () => { dragging = false; });
    area.addEventListener('pointercancel', () => { dragging = false; });
    area.addEventListener('keydown', (ev) => {
      if (fl.on && (ev.key === 'PageUp' || ev.key === 'PageDown')) { // height
        ev.preventDefault();
        pushFloor(fl.x, fl.y + (ev.key === 'PageUp' ? 1 : -1) * fl.step * (ev.shiftKey ? 10 : 1), fl.z);
        return;
      }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      if (fl.on) { const m = ev.shiftKey ? 1 : 0.1; pushFloor(fl.x + d[0] * m, fl.y, fl.z + d[1] * m); return; } // metres
      const k = ev.shiftKey ? 10 : 1;
      push(pos.x + d[0] * k, pos.y + d[1] * k);
    });

    const sendRange = (axis, lo, hi) => {
      if (axis === 'h') { w.horizontalRange = { min: lo, max: hi }; this.cmd(w.id, 'XYPAD_RANGE_H', lo.toFixed(2), hi.toFixed(2)); }
      else { w.verticalRange = { min: lo, max: hi }; this.cmd(w.id, 'XYPAD_RANGE_V', lo.toFixed(2), hi.toFixed(2)); }
      paintWindow();
      if (fl.on) pushFloor(fl.x, fl.y, fl.z); // QLC+ pulls the target back inside the new window; do the same here
      else setHandle(pos.x, pos.y);
    };

    // placed by grid area so that the pan/tilt faders can drop out in floor mode without moving anything else
    rangeH.el.style.gridArea = '1 / 2';
    rangeV.el.style.gridArea = '2 / 1';
    area.style.gridArea = '2 / 2';
    ys.el.style.gridArea = '2 / 3';
    heightCol.style.gridArea = '2 / 3';
    xs.el.style.gridArea = '3 / 2';
    ys.el.classList.add('xy-pantilt');
    xs.el.classList.add('xy-pantilt');
    const grid = h('div', { class: 'xy-grid-layout' }, rangeH.el, rangeV.el, area, ys.el, heightCol, xs.el);
    el.append(grid);

    const presets = Array.isArray(w.presetsList) ? w.presetsList : [];
    const chips = [];
    if (presets.length) {
      el.append(h('div', { class: 'xy-presets' }, presets.map((p) => {
        const b = h('button', { class: 'chip', type: 'button', title: p.typeString ? `${p.typeString}: ${p.name}` : p.name, style: p.color ? { '--chip': p.color } : null,
          onclick: () => { this.cmd(w.id, 'XYPAD_PRESET', p.id); setPreset(p.id); } },
        icon(PRESET_ICONS[p.typeString] || 'efx'), h('span', null, p.name || `Preset ${p.id}`));
        chips.push({ id: parseInt(p.id, 10), el: b });
        return b;
      })));
    }
    const setPreset = (id) => {
      const n = parseInt(id, 10);
      w.activePresetId = Number.isNaN(n) ? -1 : n;
      chips.forEach((c) => c.el.classList.toggle('is-active', c.id === w.activePresetId));
    };

    const paintAll = () => { paintWindow(); if (fl.on) setFloor(fl.x, fl.y, fl.z); else setHandle(pos.x, pos.y); };
    requestAnimationFrame(paintAll);
    setPreset(w.activePresetId);
    pos = { x: parseFloat(w.position?.x) || 0, y: parseFloat(w.position?.y) || 0 };
    applyMode();

    return {
      el,
      onMessage: (cmd, a) => {
        if (cmd === 'XYPAD' && !dragging) setHandle(parseFloat(a[0]), parseFloat(a[1]));
        else if (cmd === 'XYPAD_PRESET') setPreset(a[0]);
        else if (cmd === 'XYPAD_FLOOR') { // on | x | y | z | stage width | stage depth
          const on = a[0] === '1';
          const sx = num(a[4], fl.sx), sz = num(a[5], fl.sz);
          const resized = sx !== fl.sx || sz !== fl.sz;
          fl.sx = sx; fl.sz = sz;
          if (!dragging) { fl.x = num(a[1], fl.x); fl.y = num(a[2], fl.y); fl.z = num(a[3], fl.z); }
          if (on !== fl.on) { fl.on = on; applyMode(); } // mode switched in QLC+
          else if (fl.on) { if (resized) { paintFloorGrid(); paintZones(); } if (!dragging) setFloor(fl.x, fl.y, fl.z); }
        }
      },
    };
  }

  audio(w) {
    let enabled = !!w.enabled;
    const sw = h('label', { class: 'switch', title: 'Enable audio triggers' }, h('input', { type: 'checkbox', 'aria-label': 'Enable audio triggers' }), h('span'));
    const input = sw.querySelector('input');
    input.checked = enabled;
    input.addEventListener('change', () => { enabled = input.checked; el.classList.toggle('is-off', !enabled); this.value(w.id, enabled ? 255 : 0); });
    const bars = h('div', { class: 'audio-bars', 'aria-hidden': 'true' });
    for (let i = 0; i < Math.max(1, w.bars || 8); i++) bars.append(h('i', { style: { '--h': `${28 + ((i * 37) % 55)}%` } }));
    const fader = createFader({ min: 0, max: 100, value: w.volume ?? 100, label: 'Volume', tone: 'cyan', onInput: (v) => this.cmd(w.id, 'AUDIO_VOLUME', v) });
    const el = h('div', { class: `vc-audio${enabled ? '' : ' is-off'}` },
      h('div', { class: 'audio-head' }, h('span', { class: 'audio-title' }, w.caption || 'Audio triggers'), sw),
      h('div', { class: 'audio-body' }, bars, h('div', { class: 'audio-fader' }, fader.el)));
    return {
      el,
      onMessage: (cmd, a) => {
        if (cmd === 'AUDIOTRIGGERS' && ['0', '1', 'true', 'false'].includes(a[0])) { enabled = isOn(a[0]); input.checked = enabled; el.classList.toggle('is-off', !enabled); }
        else if (cmd === 'AUDIO_VOLUME') { const v = parseInt(a[0], 10); if (!Number.isNaN(v) && !fader.dragging) fader.set(v); }
      },
    };
  }

  matrix(w) {
    const mask = w.visibilityMask ?? 0;
    const el = h('div', { class: 'vc-matrix' });
    let fader = null, combo = null;
    const colorInputs = {};
    if (mask & MATRIX_VIS.Fader) {
      fader = createFader({ min: 0, max: 255, value: w.faderLevel ?? 0, label: 'Level', onInput: (v) => this.cmd(w.id, 'MATRIX_SLIDER', v) });
      el.append(h('div', { class: 'matrix-fader' }, fader.el));
    }
    const side = h('div', { class: 'matrix-side' });
    if (mask & MATRIX_VIS.Label) side.append(h('div', { class: 'matrix-label' }, w.caption || 'Animation'));
    const row = h('div', { class: 'matrix-colors' });
    [['color1', MATRIX_VIS.Color1], ['color2', MATRIX_VIS.Color2], ['color3', MATRIX_VIS.Color3], ['color4', MATRIX_VIS.Color4], ['color5', MATRIX_VIS.Color5]].forEach(([k, bit], i) => {
      if (!(mask & bit)) return;
      const inp = h('input', { type: 'color', class: 'color-swatch', value: parseHex(w[k]) ? w[k] : '#000000', 'aria-label': `Colour ${i + 1}` });
      inp.addEventListener('input', () => this.cmd(w.id, `MATRIX_COLOR_${i + 1}`, inp.value));
      colorInputs[k] = inp;
      row.append(inp);
    });
    if (row.children.length) side.append(row);
    if (mask & MATRIX_VIS.PresetCombo) {
      combo = h('select', { class: 'select', 'aria-label': 'Algorithm' }, (w.algorithms || []).map((n, i) => h('option', { value: i, selected: i === w.algorithmIndex }, n)));
      combo.addEventListener('change', () => this.cmd(w.id, 'MATRIX_COMBO', combo.value));
      side.append(combo);
    }
    el.append(side);
    return {
      el,
      onMessage: (cmd, a) => {
        if (cmd !== 'MATRIX_STATE') return;
        if (fader && !fader.dragging) fader.set(parseInt(a[0], 10) || 0);
        if (combo) combo.value = a[1];
        ['color1', 'color2', 'color3', 'color4', 'color5'].forEach((k, i) => { if (colorInputs[k] && parseHex(a[2 + i])) colorInputs[k].value = a[2 + i]; });
      },
    };
  }

  speed(w) {
    const mask = w.visibilityMask ?? 0;
    const showDial = !!(mask & SPEED_VIS.Dial), showTap = !!(mask & SPEED_VIS.Tap), showBeats = !!(mask & SPEED_VIS.Beats);
    const showTime = !!(mask & (SPEED_VIS.Hours | SPEED_VIS.Minutes | SPEED_VIS.Seconds | SPEED_VIS.Milliseconds));
    const showMulti = !!(mask & SPEED_VIS.Multipliers), showApply = !!(mask & SPEED_VIS.Apply);
    const presets = Array.isArray(w.presetsList) ? w.presetsList : [];
    const el = h('div', { class: 'vc-speed' });
    const timeSet = (v) => { w.currentTime = v; update(v, w.currentFactor ?? 0); this.cmd(w.id, 'SPEED_TIME', v); };
    const btn = (label, cls, fn) => h('button', { class: `sp-btn ${cls || ''}`, type: 'button', onclick: fn }, label);

    if (w.caption) el.append(h('div', { class: 'speed-caption' }, w.caption));
    const top = h('div', { class: 'speed-top' });
    const beatBtns = {};
    if (showDial) {
      const knob = createKnob({ mode: 'endless', size: 104, label: 'Speed dial', onTurn: (d) => {
        const lo = w.timeMin ?? 0, hi = w.timeMax ?? 10000;
        const next = clamp(Math.round((w.currentTime ?? 0) + d), lo, hi);
        if (next !== w.currentTime) timeSet(next);
      } });
      top.append(h('div', { class: 'speed-dial' }, knob.el));
    }
    if (showBeats || showTap) {
      const side = h('div', { class: 'speed-side' });
      if (showBeats) {
        side.append(h('div', { class: 'beats' }, [[2, '1/16'], [3, '1/8'], [4, '1/4'], [5, '1/2'], [7, '2'], [8, '4'], [9, '8'], [10, '16']].map(([v, l]) => {
          const b = btn(l, 'beat', () => this.cmd(w.id, 'SPEED_FACTOR', v));
          beatBtns[v] = b;
          return b;
        })));
      }
      if (showTap) {
        const tap = { last: 0, hist: [], timer: null, on: false };
        const tb = btn('TAP', 'tap');
        const blink = (on) => { tap.on = on; tb.classList.toggle('is-blink', on); };
        const stop = () => { clearInterval(tap.timer); tap.timer = null; blink(false); tap.last = 0; tap.hist = []; };
        tb.addEventListener('pointerdown', (e) => {
          if (e.button) return;
          const now = Date.now();
          if (tap.last && now - tap.last < 1500) {
            tap.hist.push(now - tap.last);
            const bpm = bpmFromTaps(tap.hist);
            if (!Number.isNaN(bpm) && Number.isFinite(bpm)) {
              timeSet(Math.round(bpm));
              clearInterval(tap.timer);
              tap.timer = setInterval(() => blink(!tap.on), w.currentTime || 500);
            }
          } else stop();
          tap.last = now;
        });
        tb.addEventListener('contextmenu', (e) => { e.preventDefault(); stop(); });
        side.append(tb);
      }
      top.append(side);
    }
    if (top.children.length) el.append(top);

    const spins = {};
    if (showTime) {
      const row = h('div', { class: 'speed-time' });
      const commit = () => {
        const g = (k) => spins[k]?.v ?? 0;
        timeSet(Math.max(0, g('hours') * 3600000 + g('minutes') * 60000 + g('seconds') * 1000 + g('ms')));
      };
      const spin = (key, suffix, max) => {
        const input = h('input', { class: 'spin-input', type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', 'aria-label': key });
        const s = { v: 0, editing: false, input, suffix, max };
        s.show = (val, withSuffix = true) => { s.v = clamp(parseInt(String(val).match(/-?\d+/)?.[0] ?? '0', 10) || 0, 0, max); input.value = withSuffix ? `${s.v}${suffix}` : `${s.v}`; };
        const step = (d) => { s.show(s.v + d); commit(); };
        input.addEventListener('focus', () => { s.editing = true; s.show(s.v, false); input.select(); });
        input.addEventListener('blur', () => { s.editing = false; s.show(input.value); commit(); });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); step(1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
          else if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
          else if (e.key === 'Escape') { e.preventDefault(); s.show(s.v); input.blur(); }
        });
        input.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); step(e.deltaY < 0 ? 1 : -1); }, { passive: false });
        spins[key] = s;
        s.show(0);
        return h('div', { class: 'spin' }, input,
          h('div', { class: 'spin-ctl' }, h('button', { type: 'button', tabindex: -1, 'aria-label': `${key} up`, onclick: () => step(1) }, icon('chevU')), h('button', { type: 'button', tabindex: -1, 'aria-label': `${key} down`, onclick: () => step(-1) }, icon('chevD'))));
      };
      if (mask & SPEED_VIS.Hours) row.append(spin('hours', 'h', 999));
      if (mask & SPEED_VIS.Minutes) row.append(spin('minutes', 'm', 59));
      if (mask & SPEED_VIS.Seconds) row.append(spin('seconds', 's', 59));
      if (mask & SPEED_VIS.Milliseconds) row.append(spin('ms', 'ms', 999));
      el.append(row);
    }

    let multiTop, multiBottom;
    if (showMulti) {
      multiTop = h('div', { class: 'multi-top' });
      multiBottom = h('div', { class: 'multi-bottom' });
      el.append(h('div', { class: 'speed-multi' },
        btn(icon('minus'), '', () => this.cmd(w.id, 'SPEED_DOWN')),
        h('div', { class: 'multi-label' }, multiTop, multiBottom),
        btn(icon('plus'), '', () => this.cmd(w.id, 'SPEED_UP')),
        btn(icon('x'), 'reset', () => this.cmd(w.id, 'SPEED_FACTOR', 6))));
    }
    if (showApply) el.append(btn('Apply', 'apply', () => this.cmd(w.id, 'SPEED_APPLY')));
    const presetEls = [];
    if (presets.length) {
      el.append(h('div', { class: 'speed-presets' }, presets.map((p) => {
        const b = btn(p.name || '', 'chip', () => timeSet(parseInt(p.value, 10) || 0));
        presetEls.push({ v: parseInt(p.value, 10) || 0, el: b });
        return b;
      })));
    }

    function update(time, factor) {
      w.currentTime = parseInt(time, 10) || 0;
      w.currentFactor = parseInt(factor, 10) || 0;
      const p = splitMs(w.currentTime);
      if (spins.hours && !spins.hours.editing) spins.hours.show(p.hours);
      if (spins.minutes && !spins.minutes.editing) spins.minutes.show(p.minutes);
      if (spins.seconds && !spins.seconds.editing) spins.seconds.show(p.seconds);
      if (spins.ms && !spins.ms.editing) spins.ms.show(p.ms);
      Object.entries(beatBtns).forEach(([k, b]) => b.classList.toggle('is-active', Number(k) === w.currentFactor));
      if (multiTop) { multiTop.textContent = `${SPEED_LABELS[w.currentFactor] || ''}×`; multiBottom.textContent = timeStr(w.currentTime); }
      presetEls.forEach((pe) => pe.el.classList.toggle('is-active', pe.v === w.currentTime));
    }
    update(w.currentTime ?? 0, w.currentFactor ?? 0);
    return { el, onMessage: (cmd, a) => { if (cmd === 'SPEED_STATE') update(a[0], a[1]); } };
  }

  clock(w) {
    const type = w.clockType ?? 0; // 0 = time of day / scheduler, 1 = stopwatch, 2 = countdown
    const display = h('div', { class: 'clock-display' });
    const content = h('div', { class: 'clock-content' }, display);
    if (type === 0 && (parseInt(w.scheduledDaysMask, 10) || 0) > 0) {
      const mask = parseInt(w.scheduledDaysMask, 10);
      content.append(h('div', { class: 'clock-days' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => h('span', { class: mask & (1 << i) ? 'is-on' : '' }, d))));
    }
    const el = h('div', { class: `vc-clock clock-type-${type}` }, content);
    const st = { counter: parseInt(w.currentTime, 10) || 0, running: !!w.running, timer: null, last: 0 };

    const shown = () => {
      const raw = Math.max(0, st.counter);
      return type === 2 && st.running && raw > 0 ? raw - 1 : raw;
    };
    const paint = () => { display.textContent = type === 0 ? fmtClock(st.counter) : fmtTenths(shown()); el.classList.toggle('is-running', st.running); };
    const stopTick = () => { clearInterval(st.timer); st.timer = null; };
    const startTick = () => {
      if (st.timer) return;
      st.last = Date.now();
      st.timer = setInterval(() => {
        if (!st.running) return;
        const now = Date.now(), dt = now - st.last;
        st.last = now;
        if (type === 1) st.counter += dt;
        else { st.counter = Math.max(0, st.counter - dt); if (st.counter <= 0) { st.running = false; stopTick(); } }
        paint();
      }, 100);
    };
    const sync = () => { paint(); if (type !== 0 && st.running) startTick(); else stopTick(); };

    if (type !== 0) {
      el.classList.add('is-interactive');
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      const toggle = () => { st.running = !st.running; sync(); this.cmd(w.id, 'CLOCK_PLAY', st.running ? 1 : 0); };
      const reset = () => { st.running = false; st.counter = type === 2 ? parseInt(w.targetTime, 10) || 0 : 0; sync(); this.cmd(w.id, 'CLOCK_RESET'); };
      el.addEventListener('click', (e) => { if (!e.target.closest('.clock-reset')) toggle(); });
      el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); reset(); });
      content.append(h('button', { class: 'clock-reset', type: 'button', title: 'Reset', 'aria-label': 'Reset', onclick: reset }, icon('refresh')));
    }
    sync();
    return {
      el,
      onMessage: (cmd, a) => {
        if (cmd !== 'CLOCK') return;
        st.counter = parseInt(a[0], 10) || 0;
        if (type === 0) return paint();
        if (a[1] !== undefined) st.running = isOn(a[1]);
        sync();
      },
    };
  }

  cuelist(w) {
    const steps = w.steps || [];
    const body = h('tbody');
    const rows = steps.map((s, i) => {
      const note = h('input', { class: 'cue-note', value: s.note || '', 'aria-label': `Note for step ${i + 1}`, spellcheck: 'false' });
      note.addEventListener('change', () => this.cmd(w.id, 'CUE_STEP_NOTE', i, note.value));
      note.addEventListener('click', (e) => e.stopPropagation());
      const tr = h('tr', { class: 'cue-step', 'data-index': i, onclick: () => this.cmd(w.id, 'STEP', i) },
        h('td', { class: 'cue-index' }, i + 1),
        h('td', { class: 'cue-name' }, h('span', { class: 'cue-fn' }, FN_ICONS[s.funcType] && icon(FN_ICONS[s.funcType]), h('span', null, s.funcName || `Function ${s.funcID ?? ''}`))),
        h('td', { class: 'cue-time' }, timeStr(s.fadeIn ?? 0)), h('td', { class: 'cue-time' }, timeStr(s.hold ?? 0)),
        h('td', { class: 'cue-time' }, timeStr(s.fadeOut ?? 0)), h('td', { class: 'cue-time' }, timeStr(s.duration ?? 0)),
        h('td', { class: 'cue-note-cell' }, note));
      body.append(tr);
      return tr;
    });
    const table = h('table', { class: 'cue-table' },
      h('thead', null, h('tr', null, ['#', 'Function', 'Fade in', 'Hold', 'Fade out', 'Duration', 'Note'].map((t) => h('th', null, t)))), body);

    const mk = (name, title, fn) => h('button', { class: 'cue-btn', type: 'button', title, 'aria-label': title, onclick: fn }, icon(name));
    const playBtn = mk('play', 'Play', () => this.cmd(w.id, 'PLAY'));
    const stopBtn = mk('stop', 'Stop', () => this.cmd(w.id, 'STOP'));
    const prevBtn = mk('prev', 'Previous step', () => this.cmd(w.id, 'PREV'));
    const nextBtn = mk('next', 'Next step', () => this.cmd(w.id, 'NEXT'));
    const controls = h('div', { class: 'cue-controls' }, playBtn, stopBtn, prevBtn, nextBtn);
    const content = h('div', { class: 'cue-content' }, h('div', { class: 'cue-steps' }, table), controls);
    const el = h('div', { class: 'vc-cuelist' });

    // optional side fader: 1 = crossfade (percent), 2 = step level (0-255)
    const mode = w.sideFaderMode || 0;
    let side = null, topVal, botVal, topLbl, botLbl, sf;
    if (mode) {
      const pct = mode === 1;
      sf = createFader({ min: 0, max: pct ? 100 : 255, value: w.sideFaderLevel ?? 0, label: 'Side fader', onInput: (v) => { w.sideFaderLevel = v; paintSide(); this.cmd(w.id, 'CUE_SIDECHANGE', v); } });
      topVal = h('div', { class: 'cue-side-val' }); botVal = h('div', { class: 'cue-side-val' });
      topLbl = h('div', { class: 'cue-side-lbl' }); botLbl = h('div', { class: 'cue-side-lbl' });
      side = h('div', { class: 'cue-side' }, topVal, topLbl, h('div', { class: 'cue-side-fader' }, sf.el), botLbl, botVal);
      el.append(side);
    }
    el.append(content);

    const paintSide = () => {
      if (!side) return;
      const pct = mode === 1, max = pct ? 100 : 255;
      const val = parseInt(w.sideFaderLevel, 10) || 0;
      const sfx = pct ? '%' : '';
      topVal.textContent = `${val}${sfx}`;
      botVal.textContent = pct ? `${max - val}${sfx}` : '';
      const pi = w.playbackIndex ?? -1, ni = w.nextStepIndex ?? -1, pt = w.primaryTop ?? true;
      const mark = (node, idx, primary) => { node.textContent = idx >= 0 ? `#${idx + 1}` : ''; node.classList.toggle('is-primary', primary && idx >= 0); node.classList.toggle('is-next', !primary && idx >= 0); };
      if (pi < 0) { topLbl.textContent = ''; botLbl.textContent = ''; topLbl.className = botLbl.className = 'cue-side-lbl'; return; }
      topLbl.className = botLbl.className = 'cue-side-lbl';
      if (mode === 2) { topLbl.textContent = ''; mark(botLbl, pi, true); }
      else { mark(topLbl, pt ? pi : ni, pt); mark(botLbl, pt ? ni : pi, !pt); }
    };

    const paintState = () => {
      const status = w.playbackStatus ?? 0;
      const layout = w.playbackLayout ?? 0;
      if (layout === 0) {
        playBtn.replaceChildren(icon(status === 1 ? 'pause' : 'play'));
        stopBtn.replaceChildren(icon('stop'));
        playBtn.dataset.state = status === 1 ? 'pause' : status === 2 ? 'paused' : 'idle';
        stopBtn.dataset.state = status === 0 ? 'idle' : 'on';
      } else {
        playBtn.replaceChildren(icon(status === 0 ? 'play' : 'stop'));
        stopBtn.replaceChildren(icon('pause'));
        playBtn.dataset.state = status === 0 ? 'idle' : 'on';
        stopBtn.dataset.state = status === 2 ? 'paused' : 'idle';
      }
      rows.forEach((r, i) => r.classList.toggle('active', i === w.playbackIndex));
      const active = rows[w.playbackIndex];
      if (active) active.scrollIntoView({ block: 'nearest' });
      paintSide();
    };
    paintState();
    return {
      el,
      onMessage: (cmd, a) => {
        if (cmd === 'CUE') { w.playbackIndex = parseInt(a[0], 10); paintState(); }
        else if (cmd === 'CUE_STATE') {
          w.playbackStatus = parseInt(a[0], 10); w.playbackIndex = parseInt(a[1], 10);
          if (a[2] !== undefined) w.nextStepIndex = parseInt(a[2], 10);
          if (a[3] !== undefined) { w.sideFaderLevel = parseInt(a[3], 10); if (sf && !sf.dragging) sf.set(w.sideFaderLevel); }
          if (a[4] !== undefined) w.primaryTop = isOn(a[4]);
          paintState();
        } else if (cmd === 'CUE_SIDE') {
          w.sideFaderLevel = parseInt(a[0], 10); w.primaryTop = isOn(a[1]);
          if (sf && !sf.dragging) sf.set(w.sideFaderLevel);
          paintSide();
        }
      },
    };
  }

  frame(w, solo) {
    const el = h('div', { class: solo ? 'vc-frame vc-soloframe' : 'vc-frame' });
    const content = h('div', { class: 'frame-content' });
    let collapsed = !!w.isCollapsed;
    let pageSel = null, enableBtn = null;

    const applyPage = (i, send) => {
      const total = Math.max(1, parseInt(w.totalPages, 10) || 1);
      const n = clamp(Number(i), 0, total - 1);
      if (Number.isNaN(n)) return;
      w.currentPage = n;
      if (pageSel) pageSel.value = String(n);
      [...content.children].forEach((c) => { if (c.dataset.page !== undefined) c.hidden = parseInt(c.dataset.page, 10) !== n; });
      if (send) this.cmd(w.id, 'PAGE', n);
    };

    if (w.showHeader) {
      el.classList.add('has-header');
      const collapseBtn = h('button', { class: 'frame-btn', type: 'button', title: 'Expand / collapse', 'aria-label': 'Expand or collapse' });
      const paintCollapse = () => { collapseBtn.replaceChildren(icon(collapsed ? 'chevD' : 'chevU')); content.hidden = collapsed; el.classList.toggle('is-collapsed', collapsed); };
      collapseBtn.addEventListener('click', () => { collapsed = !collapsed; paintCollapse(); this.cmd(w.id, 'COLLAPSE', collapsed ? 1 : 0); });
      paintCollapse();

      const controls = h('div', { class: 'frame-controls' });
      if (w.showEnable) {
        enableBtn = h('button', { class: `frame-btn frame-enable${w.disabled ? ' is-off' : ''}`, type: 'button', title: 'Enable / disable', 'aria-label': 'Enable or disable' }, icon('check'));
        enableBtn.addEventListener('click', () => { this.setDisabled(w.id, !w.disabled); this.cmd(w.id, 'FRAME_DISABLE', w.disabled ? 1 : 0); });
        controls.append(enableBtn);
      }
      if (w.multiPageMode) {
        const total = Math.max(1, parseInt(w.totalPages, 10) || (w.pageLabels || []).length || 1);
        const labels = w.pageLabels || [];
        pageSel = h('select', { class: 'select frame-select', 'aria-label': 'Frame page' }, Array.from({ length: total }, (_, i) => h('option', { value: i }, labels[i] || `Page ${i + 1}`)));
        pageSel.value = String(w.currentPage ?? 0);
        pageSel.addEventListener('change', () => applyPage(parseInt(pageSel.value, 10), true));
        const step = (d) => {
          let n = (parseInt(w.currentPage, 10) || 0) + d;
          if (n < 0) n = w.pagesLoop ? total - 1 : 0;
          if (n > total - 1) n = w.pagesLoop ? 0 : total - 1;
          applyPage(n, true);
        };
        controls.append(h('button', { class: 'frame-btn', type: 'button', 'aria-label': 'Previous page', onclick: () => step(-1) }, icon('chevL')), pageSel,
          h('button', { class: 'frame-btn', type: 'button', 'aria-label': 'Next page', onclick: () => step(1) }, icon('chevR')));
      }
      el.append(h('div', { class: 'frame-header' }, collapseBtn, h('div', { class: `frame-title${w.caption ? '' : ' is-empty'}` }, w.caption || '', solo && h('span', { class: 'tag', title: 'Solo frame: starting one function stops the others in this frame' }, 'Solo')), controls));
    }
    el.append(content);
    (w.children || []).forEach((c) => { this.parentOf.set(c.id, w.id); content.append(this.build(c)); });
    if (w.multiPageMode) applyPage(w.currentPage ?? 0, false);

    return {
      el,
      onDisabled: (d) => enableBtn?.classList.toggle('is-off', d),
      onMessage: (cmd, a) => { if (cmd === 'FRAME') { const n = parseInt(a[0], 10); if (!Number.isNaN(n)) applyPage(n, false); } },
    };
  }
}
