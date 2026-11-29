#!/usr/bin/env node
// Runs modern-ui/qlcplus-patch/keypad-cases.txt against the web keypad parser (public/assets/js/keypad-parser.js).
// The native parser (engine/src/keypadmath.h) runs the same file: see qlcplus-patch/keypad-test.cpp.
//
//   node dev/test-keypad.js
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const { evaluate } = await import(pathToFileURL(path.join(here, '..', 'public', 'assets', 'js', 'keypad-parser.js')).href);
const lines = readFileSync(path.join(here, '..', 'qlcplus-patch', 'keypad-cases.txt'), 'utf8').split(/\r?\n/);

let fixtures = [];
let current = new Map();
let currentDefault = 0;
let universe = 1;
let lastTargets = [];
let passed = 0;
const failures = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim() || line.startsWith('#')) continue;
  const at = `line ${i + 1}`;
  if (line.startsWith('fixtures:')) {
    fixtures = line.slice(9).split('|').map((s, k) => {
      const [u, a, c] = s.trim().split(/\s+/).map(Number);
      return { n: k + 1, universe: u, address: a, channels: c };
    });
  } else if (line.startsWith('current:')) {
    current = new Map(); currentDefault = 0;
    for (const p of line.slice(8).trim().split(/\s+/)) {
      const [k, v] = p.split('=');
      if (k === '*') currentDefault = Number(v); else current.set(Number(k), Number(v));
    }
  } else if (line.startsWith('universe:')) universe = Number(line.slice(9));
  else if (line.trim() === 'reset') lastTargets = [];
  else if (line.startsWith('case:') || line.startsWith('longcase:')) {
    const long = line.startsWith('longcase:');
    const body = line.slice(long ? 9 : 5);
    const arrow = body.lastIndexOf(' => ');
    const arrowAlt = body.startsWith('=>') ? 0 : arrow; // the command can be empty
    const cmd = long ? 'A'.repeat(600) : body.slice(0, arrowAlt < 0 ? 0 : arrowAlt).replace(/^ /, '');
    const expectText = body.slice(arrowAlt + (body.startsWith('=>') ? 2 : 4)).trim();
    const [expect, notesPart] = expectText.split(' ## ');
    const wantNotes = notesPart ? notesPart.split(' | ').map((s) => s.trim()) : [];

    const res = evaluate(cmd, { universe, fixtures, lastTargets, current: (abs) => current.get(abs) ?? currentDefault });
    let problem = '';
    if (expect.startsWith('ERROR')) {
      const want = expect.slice(5).trim().toLowerCase();
      if (!res.error) problem = `expected an error containing "${want}", got ${res.changes.length} changes`;
      else if (!res.error.toLowerCase().includes(want)) problem = `error "${res.error}" does not contain "${want}"`;
    } else if (res.error) {
      problem = `unexpected error "${res.error}"`;
    } else {
      if (expect.startsWith('COUNT')) {
        const n = Number(expect.slice(5));
        if (res.changes.length !== n) problem = `expected ${n} writes, got ${res.changes.length}`;
      } else {
        const want = expect.split(/\s+/).filter(Boolean).map((p) => p.split('=').map(Number)).sort((a, b) => a[0] - b[0]);
        const got = res.changes.map(([a, v]) => [a, v]).sort((a, b) => a[0] - b[0]);
        if (JSON.stringify(want) !== JSON.stringify(got)) problem = `expected ${want.map((x) => x.join('=')).join(' ')}, got ${got.map((x) => x.join('=')).join(' ')}`;
      }
      for (const w of wantNotes) if (!problem && !res.notes.some((n) => n.toLowerCase().includes(w.toLowerCase()))) problem = `notes ${JSON.stringify(res.notes)} lack "${w}"`;
      if (!problem) lastTargets = res.targets;
    }
    if (problem) failures.push(`${at}: ${long ? '(600 characters)' : JSON.stringify(cmd)}: ${problem}`);
    else passed++;
  } else failures.push(`${at}: cannot read this line`);
}

console.log(`${passed} cases passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAIL ' + f);
process.exit(failures.length ? 1 : 0);
