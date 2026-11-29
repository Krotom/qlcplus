// Reusable touch-friendly controls: Fader, Knob, DualRange.
import { h, clamp, icon } from './core.js';

/**
 * Vertical / horizontal fader. `p` (0..1) is mapped to value range [min, max].
 * Pointer-down on the track jumps to that position, pointer-down on the thumb drags relatively.
 */
export function createFader({
  orientation = 'v', min = 0, max = 255, value = min, step = 1,
  inverted = false, tone = '', label = 'Value', onInput, onStart, onEnd,
} = {}) {
  const vertical = orientation === 'v';
  const fill = h('div', { class: 'fader-fill' });
  const thumb = h('div', { class: 'fader-thumb' });
  const track = h('div', { class: 'fader-track' }, fill);
  const el = h('div', {
    class: `fader fader-${orientation}${inverted ? ' is-inverted' : ''}${tone ? ' tone-' + tone : ''}`,
    role: 'slider', tabindex: 0, 'aria-label': label,
    'aria-orientation': vertical ? 'vertical' : 'horizontal',
  }, track, thumb);

  let current = clamp(value, min, max);
  let dragging = false;
  let grab = 0;

  const norm = (v) => (max > min ? (v - min) / (max - min) : 0);
  const quantize = (v) => clamp(Math.round((v - min) / step) * step + min, min, max);

  function paint() {
    el.style.setProperty('--p', norm(current));
    el.setAttribute('aria-valuemin', min);
    el.setAttribute('aria-valuemax', max);
    el.setAttribute('aria-valuenow', current);
  }

  function set(v, { silent = true } = {}) {
    const next = quantize(Number(v));
    if (Number.isNaN(next)) return current;
    const changed = next !== current;
    current = next;
    paint();
    if (!silent && changed) onInput?.(current);
    return current;
  }

  // Geometric distance (px) from the fader's origin edge (bottom / left) to a screen point.
  function posOf(rect, x, y) {
    return vertical ? rect.bottom - y : x - rect.left;
  }

  function pointerP(ev, useGrab) {
    const r = el.getBoundingClientRect();
    const th = parseFloat(getComputedStyle(el).getPropertyValue('--thumb')) || 26;
    const len = (vertical ? r.height : r.width) - th;
    if (len <= 0) return 0;
    const pos = posOf(r, ev.clientX, ev.clientY);
    const p = clamp((pos - th / 2 - (useGrab ? grab : 0)) / len, 0, 1);
    return inverted ? 1 - p : p;
  }

  el.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    el.focus({ preventScroll: true });
    el.setPointerCapture(ev.pointerId);
    dragging = true;
    el.classList.add('dragging');
    onStart?.();
    const r = el.getBoundingClientRect();
    const tr = thumb.getBoundingClientRect();
    const onThumb = ev.clientX >= tr.left && ev.clientX <= tr.right && ev.clientY >= tr.top && ev.clientY <= tr.bottom;
    if (onThumb) {
      // keep the point of the thumb that was grabbed under the pointer
      grab = posOf(r, ev.clientX, ev.clientY) - posOf(r, tr.left + tr.width / 2, tr.top + tr.height / 2);
    } else {
      grab = 0;
      set(min + pointerP(ev, false) * (max - min), { silent: false });
    }
  });
  el.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    set(min + pointerP(ev, true) * (max - min), { silent: false });
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
    onEnd?.();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener('keydown', (ev) => {
    const big = Math.max(step, (max - min) / 10);
    const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big }[ev.key];
    if (d !== undefined) {
      ev.preventDefault();
      set(current + d * (ev.shiftKey ? 5 : 1), { silent: false });
    } else if (ev.key === 'Home') { ev.preventDefault(); set(min, { silent: false }); }
    else if (ev.key === 'End') { ev.preventDefault(); set(max, { silent: false }); }
  });

  el.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    set(current + (ev.deltaY < 0 ? step : -step), { silent: false });
  }, { passive: false });

  paint();
  return {
    el, set, get: () => current,
    get dragging() { return dragging; },
    setRange(lo, hi) { min = lo; max = hi; current = clamp(current, min, max); paint(); },
    setTone(t) { el.classList.remove('tone-sub', 'tone-master', 'tone-cyan'); if (t) el.classList.add('tone-' + t); },
  };
}

/* ------------------------------------------------------------------ knob */
const SWEEP = 300; // degrees of travel for bounded knobs (-150..+150)
const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/**
 * Rotary knob. mode 'bounded' maps a 300° sweep to [min,max]; mode 'endless' emits relative deltas
 * (1000 units per full turn) through onTurn(delta) and never reports an absolute value.
 */
export function createKnob({ min = 0, max = 255, value = 0, mode = 'bounded', size = 84, onInput, onTurn, label = 'Knob' } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.innerHTML = `
    <path class="k-track" d="${arc(50, 50, 42, -SWEEP / 2, SWEEP / 2)}" fill="none" stroke-width="7" stroke-linecap="round"/>
    <path class="k-fill" d="" fill="none" stroke-width="7" stroke-linecap="round"/>
    <circle class="k-body" cx="50" cy="50" r="30" stroke-width="1.5"/>
    <line class="k-ind" x1="50" y1="26" x2="50" y2="40" stroke-width="4" stroke-linecap="round"/>`;
  const fillPath = svg.querySelector('.k-fill');
  const ind = svg.querySelector('.k-ind');
  const el = h('div', { class: 'knob', role: mode === 'bounded' ? 'slider' : 'spinbutton', tabindex: 0, 'aria-label': label, style: { '--size': `${size}px` } }, svg);

  let current = clamp(value, min, max);
  let angle = 0; // endless mode indicator
  let dragging = false;
  let last = 0;

  const paint = () => {
    if (mode === 'bounded') {
      const t = max > min ? (current - min) / (max - min) : 0;
      const a = -SWEEP / 2 + t * SWEEP;
      ind.setAttribute('transform', `rotate(${a} 50 50)`);
      fillPath.setAttribute('d', t > 0.002 ? arc(50, 50, 42, -SWEEP / 2, a) : '');
      el.setAttribute('aria-valuenow', current);
      el.setAttribute('aria-valuemin', min);
      el.setAttribute('aria-valuemax', max);
    } else {
      ind.setAttribute('transform', `rotate(${angle} 50 50)`);
      fillPath.setAttribute('d', '');
    }
  };

  const pointerAngle = (ev) => {
    const r = el.getBoundingClientRect();
    return (Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180) / Math.PI + 90;
  };

  function apply(delta) {
    if (mode === 'bounded') {
      const next = clamp(Math.round(current + (delta / SWEEP) * (max - min)), min, max);
      if (next !== current) { current = next; paint(); onInput?.(current); }
    } else {
      angle = (angle + delta + 360) % 360;
      paint();
      onTurn?.(delta * (1000 / 360));
    }
  }

  el.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    el.focus({ preventScroll: true });
    el.setPointerCapture(ev.pointerId);
    dragging = true;
    last = pointerAngle(ev);
    el.classList.add('dragging');
  });
  el.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const a = pointerAngle(ev);
    let d = a - last;
    if (d > 180) d -= 360;
    else if (d < -180) d += 360;
    last = a;
    apply(d);
  });
  const end = () => { dragging = false; el.classList.remove('dragging'); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const dir = ev.deltaY < 0 ? 1 : -1;
    if (mode === 'bounded') { const n = clamp(current + dir, min, max); if (n !== current) { current = n; paint(); onInput?.(current); } }
    else apply(dir * 3.6);
  }, { passive: false });
  el.addEventListener('keydown', (ev) => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key];
    if (d === undefined) return;
    ev.preventDefault();
    if (mode === 'bounded') { const n = clamp(current + d * (ev.shiftKey ? 10 : 1), min, max); if (n !== current) { current = n; paint(); onInput?.(current); } }
    else apply(d * 3.6);
  });

  paint();
  return {
    el,
    get: () => current,
    set(v) { current = clamp(Number(v), min, max); paint(); },
    setRange(lo, hi) { min = lo; max = hi; current = clamp(current, min, max); paint(); },
    get dragging() { return dragging; },
  };
}

/* ------------------------------------------------------------------ dual range */
/** Two-thumb range bar (used for XY-pad limits). Values are 0..255. */
export function createDualRange({ orientation = 'h', lo = 0, hi = 255, onInput, label = 'Range' } = {}) {
  const vertical = orientation === 'v';
  const bar = h('div', { class: 'dr-bar' });
  const tLo = h('div', { class: 'dr-thumb', tabindex: 0, role: 'slider', 'aria-label': `${label} minimum` });
  const tHi = h('div', { class: 'dr-thumb', tabindex: 0, role: 'slider', 'aria-label': `${label} maximum` });
  const el = h('div', { class: `dual-range dr-${orientation}` }, bar, tLo, tHi);

  const paint = () => {
    // vertical bars are drawn top = 0 like the pad itself (y grows downward)
    el.style.setProperty('--lo', `${(lo / 255) * 100}%`);
    el.style.setProperty('--hi', `${(hi / 255) * 100}%`);
    tLo.setAttribute('aria-valuenow', Math.round(lo));
    tHi.setAttribute('aria-valuenow', Math.round(hi));
  };

  const valueAt = (ev) => {
    const r = el.getBoundingClientRect();
    const t = vertical ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
    return clamp(t, 0, 1) * 255;
  };

  function drag(which, thumb) {
    let active = false;
    thumb.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); thumb.setPointerCapture(ev.pointerId); active = true; });
    thumb.addEventListener('pointermove', (ev) => {
      if (!active) return;
      const v = valueAt(ev);
      if (which === 'lo') lo = Math.min(v, hi); else hi = Math.max(v, lo);
      paint();
      onInput?.(lo, hi);
    });
    const end = () => { active = false; };
    thumb.addEventListener('pointerup', end);
    thumb.addEventListener('pointercancel', end);
  }
  drag('lo', tLo);
  drag('hi', tHi);

  paint();
  return { el, set(l, hh) { lo = l; hi = hh; paint(); }, get: () => [lo, hi] };
}

/* ------------------------------------------------------------------ segmented control + switch + inline edit */
/**
 * Segmented control for 2-4 choices. options: [{ value, label, title?, icon? }]. Returns { el, set(value), get() }.
 */
export function createSegmented({ options, value, onChange, label = 'Options', small = false, scroll = false } = {}) {
  let current = value;
  const el = h('div', { class: `seg${small ? ' sm' : ''}${scroll ? ' scroll' : ''}`, role: 'group', 'aria-label': label });
  const buttons = options.map((o) => {
    const b = h('button', { type: 'button', title: o.title || null, 'aria-pressed': String(o.value === current) }, o.icon ? icon(o.icon) : null, o.label !== undefined ? h('span', null, o.label) : null);
    b.addEventListener('click', () => { if (o.value === current) return; set(o.value); onChange?.(o.value); });
    return { o, b };
  });
  const paint = () => buttons.forEach(({ o, b }) => { b.classList.toggle('active', o.value === current); b.setAttribute('aria-pressed', String(o.value === current)); });
  function set(v) { current = v; paint(); }
  el.append(...buttons.map(({ b }) => b));
  paint();
  return { el, set, get: () => current, buttons: buttons.map(({ b }) => b) };
}

/** Switch (checkbox). Returns { el, input, set(bool), get() }. */
export function createSwitch({ checked = false, onChange, label = 'Toggle' } = {}) {
  const input = h('input', { type: 'checkbox', 'aria-label': label });
  input.checked = !!checked;
  input.addEventListener('change', () => onChange?.(input.checked));
  const el = h('label', { class: 'switch', title: label }, input, h('span'));
  return { el, input, set: (v) => { input.checked = !!v; }, get: () => input.checked };
}

/**
 * Click-to-edit number (or text). Enter commits, Esc cancels, blur commits. `display()` renders the idle text.
 * parse(raw) returns the new value or undefined to reject; onCommit(value) is called only for accepted changes.
 */
export function makeEditable(el, { get, parse, onCommit, display = (v) => String(v), label = 'Edit value' } = {}) {
  el.classList.add('editable');
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', label);
  const show = () => { el.textContent = display(get()); };
  let input = null;
  const finish = (commit) => {
    if (!input) return;
    const done = input;
    input = null; // first: removing a focused input fires blur, which must not re-enter
    const raw = done.value;
    done.remove();
    if (commit) {
      const v = parse ? parse(raw) : raw;
      if (v !== undefined && v !== get()) onCommit(v);
    }
    show();
    el.focus({ preventScroll: true });
  };
  const start = () => {
    if (input) return;
    input = h('input', { class: 'editable-input', type: 'text', inputmode: 'numeric', value: String(get()), 'aria-label': label });
    el.textContent = '';
    el.append(input);
    input.focus();
    input.select();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
      e.stopPropagation();
    });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
  };
  el.addEventListener('click', start);
  el.addEventListener('keydown', (e) => { if (!input && (e.key === 'Enter' || e.key === 'F2')) { e.preventDefault(); start(); } });
  show();
  return { show, get editing() { return !!input; } };
}
