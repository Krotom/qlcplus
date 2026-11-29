#!/usr/bin/env node
// Differential fuzz test of the keypad parsers: random commands go through the web parser here and through the native one
// (engine/src/keypadmath.h, via qlcplus-patch/keypad-fuzz.cpp), and the answers have to be identical. The answers are also
// checked against the safety rules that hold for any command.
//
//   node dev/fuzz-keypad.mjs gen   <count> <commands-file> <web-answers-file>     writes the commands and the web answers
//   (build and run qlcplus-patch/keypad-fuzz.cpp on the commands file to get the native answers, see its header)
//   node dev/fuzz-keypad.mjs check <web-answers-file> <native-answers-file>       compares them
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const { evaluate, MAX_CHANGES } = await import(pathToFileURL(path.join(here, '..', 'public', 'assets', 'js', 'keypad-parser.js')).href);

const FIXTURES = [
  { n: 1, universe: 0, address: 0, channels: 8 }, { n: 2, universe: 0, address: 8, channels: 8 },
  { n: 3, universe: 1, address: 0, channels: 16 }, { n: 4, universe: 0, address: 16, channels: 4 },
  { n: 5, universe: 2, address: 500, channels: 12 },
];
const UNIVERSE = 2;
const LAST = [1, 2, 3, 600, 1030];
const current = (abs) => (abs * 37) % 256;

// the answer as one line, the same text as the native side writes
export function answer(cmd, useLast) {
  const r = evaluate(cmd, { universe: UNIVERSE, fixtures: FIXTURES, current, lastTargets: useLast ? LAST : [] });
  if (r.error) return `E ${r.error}`;
  const ch = r.changes.map(([a, v]) => `${a}=${v}`).join(',');
  return `C ${ch} | ${r.notes.join(' ; ')} | ${r.targets.join(',')}`;
}

// ---- the commands
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const WORDS = ['AT', 'THRU', 'FULL', 'ZERO', 'BY', 'OF', 'AND', '+', '-', '+%', '-%', '%', 'A', 'T', 'B', 'ENTER'];
const JUNK = ['X', '5.5', '-5', '0x10', '1e3', 'ABC', ';', ',', '٣', 'é', 'ﬁ', ' ', '"', '(', ')', '*', '/', '\\', '1_000', 'NaN', '٠'];
const NUMS = () => pick(['0', '1', '2', '3', '4', '5', '8', '9', '10', '12', '16', '50', '70', '99', '100', '101', '128', '200', '255', '256', '300', '511', '512', '513', '600', '999999999', '1000000000', '99999999999', String(Math.floor(rnd() * 600))]);
const piece = () => {
  const x = rnd();
  if (x < 0.42) return NUMS();
  if (x < 0.92) return pick(WORDS);
  return pick(JUNK);
};
const SEP = () => pick([' ', ' ', ' ', '', '  ', '\t', '   ']);
const CASEIFY = (s) => (rnd() < 0.1 ? s.toLowerCase() : s);

// mostly well formed sentences, a quarter of them wrecked by one random edit, the rest pure noise
const sentence = () => {
  const parts = [];
  const chans = [pick(['1', '3', '5', '9', '12']), pick(['', ' THRU 8', ' THRU 20', ' THRU 600', ' THRU 3 BY 2', ' AND 9', ' AND 2 AND 3', ' THRU 4 AND 9 AND 12 THRU 14'])];
  parts.push(chans.join(''));
  if (rnd() < 0.4) parts.push('OF ' + pick(['1', '2', '3', '4', '5', '6', '99', '1 THRU 3', '1 AND 3', '1 THRU 999999999']));
  parts.push(pick(['AT ' + NUMS(), 'AT % ' + NUMS(), 'AT ' + NUMS() + ' %', 'AT FULL', 'AT ZERO', 'AT 0 THRU ' + NUMS(), 'AT % 0 THRU % ' + NUMS(),
    '+ ' + NUMS(), '- ' + NUMS(), '+% ' + NUMS(), '-% ' + NUMS(), 'AT ' + NUMS() + ' AND ' + NUMS(), 'AT FULL AND ZERO', '']));
  return parts.join(' ').replace(/\s+/g, ' ');
};
const mutate = (s) => {
  const toks = s.split(' ');
  const i = Math.floor(rnd() * toks.length);
  switch (Math.floor(rnd() * 5)) {
    case 0: toks.splice(i, 1); break;
    case 1: toks.splice(i, 0, piece()); break;
    case 2: toks[i] = piece(); break;
    case 3: toks.splice(i, 0, toks[i]); break;
    default: return toks.join(' ') + ' ' + piece();
  }
  return toks.join(' ');
};
const command = () => {
  const x = rnd();
  let s;
  if (x < 0.35) s = sentence();
  else if (x < 0.75) s = mutate(rnd() < 0.5 ? mutate(sentence()) : sentence());
  else { const n = 1 + Math.floor(rnd() * 8); s = Array.from({ length: n }, piece).join(pick([' ', ' ', ''])); }
  s = s.split(' ').map((t) => t + SEP().slice(1)).join(' ');
  return CASEIFY(s);
};

const mode = process.argv[2];
if (mode === 'gen') {
  const count = Number(process.argv[3]);
  const cmds = [];
  for (let i = 0; i < count; i++) cmds.push(command().replace(/[\r\n]/g, ' '));
  cmds.push('A'.repeat(500), 'A'.repeat(501), '1 AND '.repeat(100) + '1 AT 5', '1 THRU 512 AT 5', '1 THRU 512 OF 1 THRU 5 AT 5');
  const web = [];
  let worst = 0;
  const problems = [];
  cmds.forEach((c, i) => {
    for (const useLast of [false, true]) {
      const t0 = process.hrtime.bigint();
      const a = answer(c, useLast);
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      worst = Math.max(worst, ms);
      web.push(a);
      // ---- rules that hold for every command
      if (a.startsWith('E ')) continue;
      const [ch, , tg] = a.slice(2).split(' | ');
      const changes = ch ? ch.split(',').map((x) => x.split('=').map(Number)) : [];
      if (!changes.length) problems.push(`${JSON.stringify(c)}: success without any write`);
      if (changes.length > MAX_CHANGES) problems.push(`${JSON.stringify(c)}: ${changes.length} writes`);
      for (const [abs, v] of changes) {
        if (!(Number.isInteger(v) && v >= 0 && v <= 255)) problems.push(`${JSON.stringify(c)}: value ${v} out of range`);
        if (!(Number.isInteger(abs) && abs >= 1 && abs <= 4 * 512)) problems.push(`${JSON.stringify(c)}: channel ${abs} out of range`);
      }
      if (tg === '') problems.push(`${JSON.stringify(c)}: success without targets`);
    }
  });
  writeFileSync(process.argv[4], cmds.join('\n') + '\n');
  writeFileSync(process.argv[5], web.join('\n') + '\n');
  const errors = web.filter((x) => x.startsWith('E ')).length;
  console.log(`${cmds.length} commands (${web.length} answers: ${web.length - errors} accepted, ${errors} refused), slowest ${worst.toFixed(2)} ms`);
  for (const p of problems.slice(0, 20)) console.log('  PROBLEM ' + p);
  process.exit(problems.length ? 1 : 0);
} else if (mode === 'check') {
  const web = readFileSync(process.argv[3], 'utf8').split('\n');
  const native = readFileSync(process.argv[4], 'utf8').split('\n');
  const cmds = readFileSync(process.argv[3].replace(/[^/\\]*$/, '') + 'fuzz-commands.txt', 'utf8').split('\n');
  let bad = 0;
  const n = Math.max(web.length, native.length);
  for (let i = 0; i < n; i++) {
    if (web[i] !== native[i]) {
      bad++;
      if (bad <= 15) console.log(`  DIFFERENT for ${JSON.stringify(cmds[Math.floor(i / 2)])} (${i % 2 ? 'with' : 'without'} remembered channels)\n    web:    ${web[i]}\n    native: ${native[i]}`);
    }
  }
  console.log(bad ? `${bad} answers differ` : `all ${web.length - 1} answers are identical`);
  process.exit(bad ? 1 : 0);
}
