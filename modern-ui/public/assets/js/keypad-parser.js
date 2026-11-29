// DMX keypad parser: lighting-console style commands. Pure code (no DOM, no network), so node can load it for the tests.
// The native Simple Desk keypad uses the same grammar and the same rules: engine/src/keypadmath.h is a port of this file,
// and both are checked against the same cases (qlcplus-patch/keypad-cases.txt, run by dev/test-keypad.js and
// qlcplus-patch/keypad-test.cpp). Change one, change the other, and run both.
//
//   5 AT 128                       channel 5 to 128
//   1 THRU 8 AT FULL               channels 1-8 to 255
//   1 THRU 8 AT 0 THRU 255         linear ramp across the range
//   1 THRU 9 BY 2 AT 200           every second channel
//   5 AT % 50                      "%" = percent of 255  (50 % -> 128);  "AT 50 %" is the same
//   3 +% 20                        raise channel 3 by 20 % of its current value   (+  -  +%  -%)
//   1 OF 1 THRU 8 AT % 50          channel 1 of fixtures 1-8 to 50 %
//   1 THRU 3 OF 2 AT FULL          channels 1-3 of fixture 2
//   1 AND 5 AND 9 AT FULL          AND picks specific channels (or fixtures); ranges and singles can be mixed
//   1 AND 2 AND 3 OF 1 AT 50 AND 70     AND after AT lists values: ch1 = 50, ch2 = 70, the last value repeats (ch3 = 70)
//   AT ZERO                        with no channels typed: the channels of the last command that named some
//
// The base grammar is a port of QLC+'s KeyPadParser (engine/src/keypadparser.cpp). "%", "OF" and "AND" are additions.
//
// What makes it safe to type into (the rules the tests pin down):
//  * a command is checked completely before anything is returned: an error means NOTHING changes
//  * a command that names channels but gives no action ("5", "1 THRU 8") is refused, it never writes 0
//  * a word that needs a number ("AT", "THRU", "BY", "OF", "AND", "+", "%") at the end or before another word is refused
//  * two numbers in a row ("1 2") are refused: it needs THRU, BY or AND between them
//  * channel and fixture numbers start at 1; channel numbers go up to 512; BY needs 1 or more
//  * a backwards range ("8 THRU 1") is read as "1 THRU 8"; the same channel twice is written once
//  * values are limited to 0-255 (percent to 0-100) and the command says so in its notes
//  * limits on the input: 500 characters, numbers up to 9 digits, at most 8192 channel writes per command

export const MAX_TEXT = 500;
export const MAX_DIGITS = 9;
export const MAX_CHANGES = 8192;
const MAX_CHANNEL = 512;
const MAX_LIST = 4096; // longest list of channels / fixtures one range can be expanded to

const WORDS = /AT|THRU|FULL|ZERO|BY|OF|AND|\+%|-%|%|[ATB+-]/g;
// upper case and white space are ASCII only, so that the native parser reads a text exactly the same way
const asciiUpper = (s) => s.replace(/[a-z]+/g, (m) => m.toUpperCase());
export const tokenize = (cmd) => cmd.replace(/ENTER/g, ' ').replace(WORDS, ' $& ').split(/[ \t\r\n\f\v]+/).filter(Boolean);
const clamp255 = (v) => Math.min(255, Math.max(0, v));
const pctToDmx = (p) => Math.round((Math.min(100, Math.max(0, p)) * 255) / 100);
const KNOWN = new Set(['AT', 'A', 'THRU', 'T', 'FULL', 'ZERO', 'BY', 'B', 'OF', 'AND', '+', '-', '+%', '-%', '%']);
const PLAIN = ['AT', 'THRU', 'FULL', 'ZERO']; // "last" values that stand for a plain value (not a + - step)

/**
 * @param {string} text
 * @param {{universe:number, fixtures:Array<{n:number,universe:number,address:number,channels:number}>,
 *          current:(abs:number)=>number, lastTargets?:number[]}} ctx
 *        universe is 1 based (it is the one plain channel numbers belong to); a fixture's universe and address are 0 based;
 *        abs channels are 1 based over all universes: (universe - 1) * 512 + channel
 * @returns {{changes:Array<[number,number]>, notes:string[], targets:number[]} | {error:string}}
 */
export function evaluate(text, ctx) {
  if (text.length > MAX_TEXT) return { error: 'The command is too long.' };
  const tokens = tokenize(asciiUpper(text));
  if (!tokens.length) return { error: 'Type a command first.' };

  const fixtures = ctx.fixtures || [];
  const lastTargets = ctx.lastTargets || [];
  const notes = [];
  const note = (s) => { if (!notes.includes(s)) notes.push(s); };
  const err = (error) => ({ error });

  let group = 'chan'; // which part of the sentence we are in: chan -> fix -> value
  let last = 'NONE';
  let expect = null; // a word that still needs its number: the next token has to be that number
  let acted = false; // AT, FULL, ZERO or a + - step was typed
  let prevNum = false; // the previous token was a number
  // A selection is a list of ranges, built up with AND: "1 THRU 4 AND 9 AND 12 THRU 14".
  const ch = { ranges: [] };
  const fix = { ranges: [] };
  const lastRange = (sel) => sel.ranges[sel.ranges.length - 1];
  let fromVal = 0, toVal = 0;
  const values = []; // finished entries of "AT 50 AND 70": { from, to }; the one being typed is fromVal/toVal
  let usedOf = false;
  let haveVal = false; // a value (number, FULL or ZERO) has been given for the entry being typed
  let pending = false; // a "%" came before the number
  let lastNum = null; // { slot, raw } of the number just read, for a trailing "%"
  const conv = (raw) => {
    if (!pending) return raw;
    pending = false;
    if (raw > 100) note('percent above 100 was limited to 100');
    return pctToDmx(raw);
  };
  const pct = (raw) => { if (raw > 100) note('percent above 100 was limited to 100'); return pctToDmx(raw); };

  for (const t of tokens) {
    const wasNum = lastNum;
    lastNum = null;
    const isNum = /^[0-9]+$/.test(t);

    if (!isNum) {
      if (!KNOWN.has(t)) return err(`Unknown word "${t.slice(0, 20)}".`);
      if (expect) {
        const ok = (expect === 'AT' && (t === 'FULL' || t === 'ZERO' || t === '%'))
          || (expect === 'THRU' && group === 'value' && t === '%')
          || ((expect === '+' || expect === '-') && t === '%');
        if (!ok) return err(`${expect} needs a number after it.`);
      }
      prevNum = false;

      if (t === 'AT' || t === 'A') { group = 'value'; last = 'AT'; expect = 'AT'; acted = true; }
      else if (t === 'THRU' || t === 'T') {
        if (group === 'value') {
          if (last !== 'AT' || !haveVal) return err('THRU needs a value before it: AT 0 THRU 255.');
        } else if (!lastRange(group === 'fix' ? fix : ch)) return err('Put a number before THRU.');
        last = 'THRU'; expect = 'THRU';
      }
      else if (t === 'FULL') { group = 'value'; fromVal = toVal = 255; last = 'FULL'; haveVal = true; acted = true; expect = null; }
      else if (t === 'ZERO') { group = 'value'; fromVal = toVal = 0; last = 'ZERO'; haveVal = true; acted = true; expect = null; }
      else if (t === 'BY' || t === 'B') {
        if (group === 'value') return err('BY goes with channels or fixtures: 1 THRU 9 BY 2.');
        if (!lastRange(group === 'fix' ? fix : ch)) return err('Put a number before BY.');
        last = 'BY'; expect = 'BY';
      }
      else if (t === 'OF') {
        if (usedOf) return err('OF can only be used once.');
        if (group === 'value') return err('OF comes before AT: 1 OF 2 AT 50.');
        group = 'fix'; last = 'OF'; expect = 'OF'; usedOf = true;
      }
      else if (t === 'AND') {
        if (group === 'value') { // value list: "AT 50 AND 70 AND FULL"
          if (!PLAIN.includes(last)) return err('AND between values works with plain values only, not with + - or %-steps.');
          if (!haveVal) return err('Put a value before AND, e.g. "AT 50 AND 70".');
          values.push(last === 'FULL' ? { from: 255, to: 255 } : last === 'ZERO' ? { from: 0, to: 0 } : { from: fromVal, to: toVal });
          fromVal = toVal = 0; pending = false; haveVal = false; last = 'AT'; expect = 'AT';
          continue;
        }
        if (!lastRange(group === 'fix' ? fix : ch)) return err(`Put a ${group === 'fix' ? 'fixture' : 'channel'} number before AND.`);
        last = 'AND'; expect = 'AND';
      }
      else if (t === '+' || t === '-' || t === '+%' || t === '-%') {
        group = 'value'; last = { '+': 'PLUS', '-': 'MINUS', '+%': 'PLUSPERCENT', '-%': 'MINUSPERCENT' }[t]; expect = t; acted = true;
      }
      else if (t === '%') {
        if (group !== 'value') return err('Use % with a value: AT % 50.');
        if (wasNum) { // a % after the number: "AT 50 %"
          if (last === 'AT' && wasNum.slot === 'at') fromVal = toVal = pct(wasNum.raw);
          else if (last === 'THRU' && wasNum.slot === 'to') toVal = pct(wasNum.raw);
          else if (last === 'PLUS' || last === 'MINUS') toVal = pct(wasNum.raw);
          else return err('Put % before the number: AT % 50.');
        } else if (last === 'PLUS' || last === 'MINUS') { // "+ %" is "+%"
          last = last === 'PLUS' ? 'PLUSPERCENT' : 'MINUSPERCENT'; expect = last === 'PLUSPERCENT' ? '+%' : '-%';
        } else { pending = true; expect = '%'; } // "AT % 50"
      }
      else return err(`Unknown word "${t.slice(0, 20)}".`);
      continue;
    }

    // ---- a number
    if (t.length > MAX_DIGITS) return err('A number is too large.');
    const n = parseInt(t, 10);
    const adjacent = prevNum; // two numbers in a row
    prevNum = true;
    expect = null;

    if (adjacent) return err(group === 'value' ? 'Put AND between values.' : 'Put THRU, BY or AND between the numbers.');

    if (group === 'value') {
      if (last === 'FULL' || last === 'ZERO') return err(`${last} takes no number.`);
      haveVal = true;
      lastNum = { slot: null, raw: n };
      switch (last) {
        case 'AT': fromVal = toVal = conv(n); lastNum.slot = 'at'; break;
        case 'THRU': toVal = conv(n); lastNum.slot = 'to'; break;
        default: toVal = n; // PLUS, MINUS, PLUSPERCENT, MINUSPERCENT
      }
      continue;
    }

    const sel = group === 'fix' ? fix : ch;
    const what = group === 'fix' ? 'Fixtures' : 'Channels';
    if (last === 'BY') {
      if (n < 1) return err('BY needs 1 or more.');
      lastRange(sel).by = n;
    } else if (last === 'THRU') {
      if (n < 1) return err(`${what} start at 1.`);
      lastRange(sel).to = n;
    } else {
      if (n < 1) return err(`${what} start at 1.`);
      if (sel.ranges.length && last !== 'AND') return err('Put AND between the numbers.');
      sel.ranges.push({ from: n, to: n, by: 1 });
    }
  }

  if (expect) return err(`${expect} needs a number after it.`);
  if (!acted) return err('Say what to do: add AT <value>, FULL or ZERO.');

  if (values.length) { // finish the value list; it has to be plain values all the way
    if (!PLAIN.includes(last)) return err('AND between values works with plain values only, not with + - or %-steps.');
    if (!haveVal) return err('Put a value after AND, e.g. "AT 50 AND 70".');
    values.push(last === 'FULL' ? { from: 255, to: 255 } : last === 'ZERO' ? { from: 0, to: 0 } : { from: fromVal, to: toVal });
  }
  const valueFor = (pos) => values[Math.min(pos, values.length - 1)]; // the last value is reused for the remaining channels

  // a range with its ends the right way round, limited to what can exist, in the order typed without duplicates
  const expand = (sel, cap) => {
    const out = [];
    const seen = new Set();
    for (const r of sel.ranges) {
      const a = Math.min(r.from, r.to), b = Math.min(Math.max(r.from, r.to), cap);
      for (let n = a; n <= b; n += r.by) if (!seen.has(n)) { seen.add(n); out.push(n); }
    }
    return out;
  };
  const above = (sel, limit) => sel.ranges.some((r) => Math.max(r.from, r.to) > limit);

  let groups; // one entry per ramp step; each is a list of { abs: absolute channel, pos: its place in the typed channel list }
  if (fix.ranges.length) {
    if (!ch.ranges.length) return err('Name a channel before OF, e.g. "1 OF 1 THRU 8 AT % 50".');
    if (!fixtures.length) return err('No fixtures known yet. Define fixtures in QLC+, then load the workspace in the Fixtures panel.');
    if (above(ch, MAX_CHANNEL)) note(`channels above ${MAX_CHANNEL} do not exist`);
    const chans = expand(ch, MAX_CHANNEL);
    groups = [];
    const missing = [];
    for (const n of expand(fix, MAX_LIST)) {
      const f = fixtures.find((x) => x.n === n);
      if (!f) { missing.push(n); continue; }
      const valid = chans.map((c, pos) => ({ c, pos })).filter((x) => x.c >= 1 && x.c <= f.channels);
      if (valid.length < chans.length) note(`fixture ${n} has only ${f.channels} channels`);
      groups.push(valid.map((x) => ({ abs: f.universe * MAX_CHANNEL + f.address + x.c, pos: x.pos })));
    }
    if (missing.length) note(missing.length === 1 ? `fixture ${missing[0]} does not exist` : `fixtures ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ' ...' : ''} do not exist`);
    if (!groups.length) return err(notes.join('; ') || 'No matching fixtures.');
  } else if (ch.ranges.length) {
    if (above(ch, MAX_CHANNEL)) note(`channels above ${MAX_CHANNEL} do not exist`);
    const all = expand(ch, MAX_CHANNEL).map((c, pos) => ({ abs: (ctx.universe - 1) * MAX_CHANNEL + c, pos }));
    if (!all.length) return err(`There are no channels in 1-${MAX_CHANNEL}.`);
    // with a value list the channels are one group (each gets its own value); otherwise every channel is a ramp step of its own
    groups = values.length ? [all] : all.map((x) => [{ abs: x.abs, pos: 0 }]);
  } else {
    // no channels typed: the channels of the last command that named some, and the rest of the command works as usual
    if (!lastTargets.length) return err('Nothing selected yet.');
    const all = lastTargets.map((abs, pos) => ({ abs, pos }));
    groups = values.length ? [all] : all.map((x) => [{ abs: x.abs, pos: 0 }]);
  }

  const targets = groups.flat().map((x) => x.abs);
  if (targets.length > MAX_CHANGES) return err(`That is more than ${MAX_CHANGES} channels.`);
  if (!targets.length) return err(notes.join("; ") || "Nothing to do.");
  const span = groups.length - 1;
  const delta = toVal !== fromVal && span > 0 ? (toVal - fromVal) / span : 0;
  const changes = [];
  groups.forEach((g, i) => {
    const v = fromVal + delta * i;
    for (const { abs, pos } of g) {
      const cur = ctx.current(abs);
      let val;
      if (values.length) {
        const e = valueFor(pos);
        val = Math.round(e.from + (e.to !== e.from && span > 0 ? ((e.to - e.from) / span) * i : 0));
      } else if (last === 'PLUS') val = cur + toVal;
      else if (last === 'MINUS') val = cur - toVal;
      else if (last === 'PLUSPERCENT') val = Math.round(cur * (1 + toVal / 100));
      else if (last === 'MINUSPERCENT') val = Math.round(cur - cur * (toVal / 100));
      else if (last === 'ZERO') val = 0;
      else if (last === 'FULL') val = 255;
      else val = Math.round(v);
      if (val > 255) note('values above 255 were limited to 255');
      changes.push([abs, clamp255(val)]);
    }
  });
  return { changes, notes, targets };
}
