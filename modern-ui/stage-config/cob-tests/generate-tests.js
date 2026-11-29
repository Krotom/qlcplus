#!/usr/bin/env node
/*
  Channel tests for the 8-channel MARK COB SPOT (best match: COB SPOT 80).

      node generate-tests.js    ->   cob-tests.qxw   (QLC+ workspace: one fixture, one scene per test, a Virtual Console page)
                                     COB-CHANNEL-TESTS.md   (printable test sheet with a column to write what you see)

  The tests are a single table (TESTS below): edit it, run the script again, and both files stay in sync.

  What is certain and what is not
    CH1 master dimmer, CH2 red, CH3 green, CH4 blue, CH5 white   - agree in every MARK manual and with your own observation
    CH6, CH7, CH8                                                - manual V2.3: strobe, program speed, macro (see MANUAL below);
                                                                   V2.2 words CH8 51-100 differently; the band edges and how the
                                                                   channels interact are what these tests are meant to settle.
*/
'use strict';
const fs = require('fs');
const path = require('path');

const FIXTURE = { name: 'COB SPOT 80 TEST', manufacturer: 'MARK', model: 'COB SPOT 80', mode: '8 CHANNEL', universe: 0, address: 0 }; // address 1; re-patch in QLC+ if the unit is set differently
const KEYS = ['m', 'r', 'g', 'b', 'w', 's', 'p', 'x']; // channel 1..8: master red green blue white strobe? speed? macro
const CH_NAMES = ['Master', 'Red', 'Green', 'Blue', 'White', 'CH6 (strobe?)', 'CH7 (speed?)', 'CH8 (macro)'];

const MANUAL = {
  v23: 'CH6: 0 open, 1-255 strobe slow to fast.  CH7: 0-255 speed of the CH8 programs.  CH8: 0-50 none, 51-100 jump color change, 101-150 gradual change, 151-200 pulse change, 201-255 sound color change.',
  v22: 'Same, but CH6 0 = "no function" and CH8 51-100 = "program colour selection".',
};

/* ------------------------------------------------------------------ the tests */
// [id, caption, values, what the manual says, what to look at]
const T = (id, caption, v, expect, watch) => ({ id, caption, v, expect, watch: watch || '' });
const GROUPS = [
  {
    key: 'A', title: 'A  Baseline: mode, channel order, master', color: 0x4a5568,
    intro: 'Run these first. They confirm the unit is really in 8-channel mode at the address you patched, and that channels 1-5 are what we think.',
    tests: [
      T('A0', 'all zero', {}, 'dark'),
      T('A1', 'master only', { m: 255 }, 'dark - no colour is on yet', 'does the master alone make light?'),
      T('A2', 'red', { m: 255, r: 255 }, 'red'),
      T('A3', 'green', { m: 255, g: 255 }, 'green'),
      T('A4', 'blue', { m: 255, b: 255 }, 'blue'),
      T('A5', 'white', { m: 255, w: 255 }, 'white (the separate white LED)', 'compare its tint with A6'),
      T('A6', 'R+G+B', { m: 255, r: 255, g: 255, b: 255 }, 'white-ish mix of R, G and B'),
      T('A7', 'master 25%', { m: 64, w: 255 }, 'dimmer', 'brightness steps A7 / A8 / A9: linear or curved?'),
      T('A8', 'master 50%', { m: 128, w: 255 }, 'dimmer'),
      T('A9', 'master 100%', { m: 255, w: 255 }, 'full'),
      T('A10', 'red, master 0', { m: 0, r: 255 }, 'unknown', 'does colour light with the master at 0? (does the master gate the colours?)'),
    ],
  },
  {
    key: 'B', title: 'B  CH6: strobe? (white on, everything else 0)', color: 0x9c5a14,
    intro: 'Is CH6 a strobe, and at which value does the flashing start? Sister models start at 1, 6, 11 or 16, so we test around all of them.',
    tests: [0, 1, 5, 6, 10, 11, 16, 64, 128, 255].map((s) => T(`B${s}`, `CH6 = ${s}`, { m: 255, w: 255, s },
      s === 0 ? 'steady (open)' : 'strobe, slow to fast', s === 0 ? 'must be steady' : 'flashing yet? how fast?')),
  },
  {
    key: 'C', title: 'C  CH8: macro bands (master 255, RGBW 0, CH7 = 128)', color: 0x2f6f5e,
    intro: 'The most important group. Step through CH8 and write down what the light does. The edges (50/51, 100/101, 150/151, 200/201) tell us whether the manual\'s bands are right.',
    tests: [0, 25, 50, 51, 75, 100, 101, 125, 150, 151, 175, 200, 201, 230, 255].map((x) => T(`C${x}`, `CH8 = ${x}`, { m: 255, p: 128, x },
      x <= 50 ? 'no function (dark)' : x <= 100 ? 'program: jump / colour selection' : x <= 150 ? 'program: gradual change' : x <= 200 ? 'program: pulse change' : 'sound colour change',
      x >= 201 ? 'needs music or claps; what does it do in silence?' : 'does it step, fade or hold one colour?')),
  },
  {
    key: 'D', title: 'D  CH7: speed? (master 255, RGBW 0)', color: 0x5b4a9e,
    intro: 'The manual says CH7 only sets the speed of the CH8 programs. Check that it does, in which bands, and that it does nothing on its own.',
    tests: [
      T('D1', 'gradual, speed 0', { m: 255, x: 125, p: 0 }, 'slowest or fastest?', 'note which end is fast'),
      T('D2', 'gradual, speed 32', { m: 255, x: 125, p: 32 }, 'faster/slower than D1'),
      T('D3', 'gradual, speed 128', { m: 255, x: 125, p: 128 }, ''),
      T('D4', 'gradual, speed 255', { m: 255, x: 125, p: 255 }, 'the other extreme'),
      T('D5', 'pulse, speed 0', { m: 255, x: 175, p: 0 }, 'speed affects pulse?'),
      T('D6', 'pulse, speed 255', { m: 255, x: 175, p: 255 }, ''),
      T('D7', 'jump/select, speed 0', { m: 255, x: 75, p: 0 }, 'speed affects it, or does it hold one colour?'),
      T('D8', 'jump/select, speed 255', { m: 255, x: 75, p: 255 }, ''),
      T('D9', 'CH7 alone (no macro)', { m: 255, w: 255, x: 0, p: 255 }, 'no effect - white stays steady', 'must be steady'),
      T('D10', 'sound band, speed 0', { m: 255, x: 230, p: 0 }, 'speed affects sound mode?', 'music on'),
      T('D11', 'sound band, speed 255', { m: 255, x: 230, p: 255 }, '', 'music on'),
    ],
  },
  {
    key: 'E', title: 'E  Interactions (macro gradual 125, speed 128 unless noted)', color: 0x8a3b4d,
    intro: 'What wins when a program and a manual colour, the master, or the strobe are used together?',
    tests: [
      T('E1', 'macro + red 255', { m: 255, x: 125, p: 128, r: 255 }, 'unknown', 'does the program ignore it, mix with it, or does red win?'),
      T('E2', 'macro + white 255', { m: 255, x: 125, p: 128, w: 255 }, 'unknown'),
      T('E3', 'macro, master 0', { m: 0, x: 125, p: 128 }, 'unknown', 'does the master gate programs?'),
      T('E4', 'macro, master 128', { m: 128, x: 125, p: 128 }, 'unknown', 'does the master dim programs?'),
      T('E5', 'macro + CH6 = 128', { m: 255, x: 125, p: 128, s: 128 }, 'unknown', 'does CH6 strobe a program?'),
      T('E6', 'jump + CH6 = 128', { m: 255, x: 75, p: 128, s: 128 }, 'unknown'),
      T('E7', 'sound + white', { m: 255, w: 255, x: 230 }, 'unknown', 'music on: does white stay on or does sound mode take over?'),
      T('E8', 'sound only', { m: 255, x: 230, p: 128 }, 'sound colour change', 'play music, then silence: does it keep changing, hold or go dark?'),
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.tests.map((t) => ({ ...t, group: g })));

/* ------------------------------------------------------------------ helpers */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const vals = (t) => KEYS.map((k) => t.v[k] ?? 0);
const argb = (rgb) => 0xff000000 + rgb; // QLC+ stores colours as unsigned ARGB
const fixtureValue = (t) => vals(t).map((v, i) => `${i},${v}`).join(',');

/* ------------------------------------------------------------------ workspace */
let vcId = 0;
const id = () => vcId++;
const bgOf = (rgb) => `<Appearance>\n      <BackgroundColor>${argb(rgb)}</BackgroundColor>\n     </Appearance>`;

const scenes = ALL.map((t, i) => ` <Function ID="${i}" Type="Scene" Name="${esc(`${t.id} ${t.caption}`)}" Path="${esc('COB tests/' + t.group.title.split('  ')[0] + ' ' + t.group.title.split('  ')[1].split(':')[0])}">
  <Speed FadeIn="0" FadeOut="0" Duration="0"/>
  <FixtureVal ID="0">${fixtureValue(t)}</FixtureVal>
 </Function>`).join('\n');

const pageFrameId = id();
const sliders = KEYS.map((k, i) => `    <Slider Caption="${esc(CH_NAMES[i])}" ID="${id()}" WidgetStyle="Slider" InvertedAppearance="false">
     <WindowState Visible="True" X="${20 + i * 82}" Y="20" Width="76" Height="300"/>
     ${bgOf(0x333333)}
     <SliderMode ValueDisplayStyle="Exact">Level</SliderMode>
     <Level LowLimit="0" HighLimit="255" Value="0">
      <Channel Fixture="0">${i}</Channel>
     </Level>
    </Slider>`).join('\n');

const soloId = id();
const BTN_W = 118, BTN_H = 54, GAP = 8, PER_ROW = 9, LABEL_H = 30;
let y = 8;
let soloChildren = '';
let fnIndex = 0;
for (const g of GROUPS) {
  soloChildren += `    <Label Caption="${esc(g.title)}" ID="${id()}">
     <WindowState Visible="True" X="8" Y="${y}" Width="${PER_ROW * (BTN_W + GAP)}" Height="${LABEL_H}"/>
     <Appearance>
      <Font>Roboto Condensed,15,-1,5,700,0,0,0,0,0,0,0,0,0,0,1</Font>
     </Appearance>
    </Label>\n`;
  y += LABEL_H + 4;
  g.tests.forEach((t, i) => {
    const x = 8 + (i % PER_ROW) * (BTN_W + GAP);
    const row = Math.floor(i / PER_ROW);
    soloChildren += `    <Button Caption="${esc(`${t.id}  ${t.caption}`)}" ID="${id()}">
     <WindowState Visible="True" X="${x}" Y="${y + row * (BTN_H + GAP)}" Width="${BTN_W}" Height="${BTN_H}"/>
     ${bgOf(g.color)}
     <Function ID="${fnIndex++}"/>
     <Action>Toggle</Action>
    </Button>\n`;
  });
  y += Math.ceil(g.tests.length / PER_ROW) * (BTN_H + GAP) + 14;
}
const SOLO_W = PER_ROW * (BTN_W + GAP) + 16;

const workspace = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE Workspace>
<Workspace xmlns="http://www.qlcplus.org/Workspace" CurrentWindow="VirtualConsole">
 <Creator>
  <Name>Q Light Controller Plus</Name>
  <Version>5.3.1</Version>
  <Author>generated COB channel tests</Author>
 </Creator>
 <Engine>
  <InputOutputMap>
   <BeatGenerator BeatType="Internal" BPM="120"/>
   <Universe Name="Universe 1" ID="0"/>
  </InputOutputMap>
  <Fixture>
   <Manufacturer>${FIXTURE.manufacturer}</Manufacturer>
   <Model>${FIXTURE.model}</Model>
   <Mode>${FIXTURE.mode}</Mode>
   <ID>0</ID>
   <Name>${FIXTURE.name}</Name>
   <Universe>${FIXTURE.universe}</Universe>
   <Address>${FIXTURE.address}</Address>
   <Channels>8</Channels>
  </Fixture>
${scenes}
 </Engine>
 <VirtualConsole>
  <Frame Caption="COB tests" ID="${pageFrameId}">
   <Appearance>
    <Font>Roboto Condensed,16,-1,5,400,0,0,0,0,0,0,0,0,0,0,1</Font>
   </Appearance>
   <WindowState Visible="True" X="0" Y="0" Width="1920" Height="1080"/>
   <AllowResize>False</AllowResize>
   <ShowHeader>False</ShowHeader>
   <ShowEnableButton>True</ShowEnableButton>
   <Collapsed>False</Collapsed>
   <Disabled>False</Disabled>
${sliders}
   <SoloFrame Caption="Tests (only one runs at a time)" ID="${soloId}">
    <Appearance>
     <Font>Roboto Condensed,16,-1,5,400,0,0,0,0,0,0,0,0,0,0,1</Font>
    </Appearance>
    <WindowState Visible="True" X="700" Y="12" Width="${SOLO_W}" Height="${y + 10}"/>
    <AllowResize>False</AllowResize>
    <ShowHeader>False</ShowHeader>
    <ShowEnableButton>False</ShowEnableButton>
    <Collapsed>False</Collapsed>
    <Disabled>False</Disabled>
${soloChildren}   </SoloFrame>
  </Frame>
 </VirtualConsole>
</Workspace>
`;

/* ------------------------------------------------------------------ test sheet for the Net.DO MAX512 console (faders, DMX read-out, no number entry) */
// MAX512 facts: fixtures A1-A15 / B1-B15 are picked with the FIXTURE (A)/(B) key plus number keys 1-15; in Manual mode the CH1~CH16 faders
// set the chosen fixture's channels 1-16 (keys 17-32 switch to 17-32); default patch is 30 fixtures x 16 channels (A1 = DMX 1, A2 = 17 ...).
// Per the user: the console shows the DMX value of faders and of the X/Y wheels, and X/Y can be disabled per fixture so nothing is locked.
const SHORT = ['CH1 master', 'CH2 red', 'CH3 green', 'CH4 blue', 'CH5 white', 'CH6', 'CH7', 'CH8'];
const val = (v) => String(v);

/** First row of a group: the full state. Later rows: only the channels that changed since the previous row. */
function changes(prev, cur) {
  const parts = [];
  KEYS.forEach((k, i) => {
    const before = prev ? (prev.v[k] ?? 0) : 0;
    const after = cur.v[k] ?? 0;
    if (prev ? before !== after : after !== 0) parts.push(`${SHORT[i]} ${prev ? '→' : '='} ${val(after)}`);
  });
  return parts.join(', ');
}
const groupTable = (g) => {
  const rows = g.tests.map((t, i) => {
    const prev = g.tests[i - 1];
    const ch = changes(prev, t);
    const what = i === 0 ? ['all channels 0', ch].filter(Boolean).join('; ') : ch || 'all channels to 0';
    return `| **${t.id}** | ${what} | ${t.expect || ''} | ${t.watch} | |`;
  });
  return ['| ID | Set (DMX value on the console display) | Manual / expected | Watch for | What you see |', '| --- | --- | --- | --- | --- |', ...rows].join('\n');
};
const groupExtra = (g) => {
  if (g.key === 'B') return '\nThen slow-sweep CH6 from 0 upwards and write down the first DMX value at which the light flashes: ______ ; faster towards high values? ____\n';
  if (g.key === 'C') return '\nThen slow-sweep CH8 from 0 to 255 and write down the DMX value at every change of behaviour: ______________________\n';
  return '';
};

const md = `# MARK COB SPOT — channel tests on the Net.DO MAX512

Fixture under test: one COB spot, 8-channel mode. The other MARK COB models are 7-channel (COB SPOT 60) or 9-channel (COB SPOT 50.5, 100),
so with "not 7, not 9" the unit is almost certainly the **COB SPOT 80**. Channels 1–5 are certain; this sheet settles **CH6, CH7 and CH8**.
It is written for the MAX512 itself: no PC and no number entry are needed, you set each value by moving a fader until the console shows it.
(\`cob-tests.qxw\` in this folder is an optional QLC+ version of the same states.)

What the COB SPOT 80 manual claims (V2.3): ${MANUAL.v23}
V2.2 differs slightly: ${MANUAL.v22}

## Before you start

**On the fixture**
1. Menu → \`d001\` = 8-channel mode, DMX address 1 (\`4001\` would be the 4-channel mode and then everything below is shifted). Address you set: ______

**On the MAX512**
2. Power up and note the model/version on the LCD. By default the console is patched as 30 fixtures × 16 channels, so **fixture A1 = DMX address 1** — exactly the COB. (If someone changed the patch: PROGRAM → double-click FIXTURE (A) → number key 1 → turn the X wheel to the DMX-address item; it must read 001. Press PROGRAM to leave.)
3. **Select the fixture:** press **FIXTURE (A)**, then number key **1**. Its indicator lights = A1 is selected (a slowly flickering key means "remaining", not selected). Select only A1. The faders **CH1–CH8** now set the COB's channels 1–8 (the keys beside the fader group must be on **1–16**, not 17–32). Leave CH9–CH16 at 0.
4. **Disable X/Y for A1** (in A1's setting screen, PROGRAM → double-click FIXTURE (A) → key 1 → the X/Y items) so the wheels do not lock any fader. The manual does not describe the "off" setting, so check afterwards: move CH1–CH8 one by one, every fader must move the light or at least change its displayed value. Press PROGRAM to leave. Do not change the *number of channels* of a fixture: the manual warns that this shifts the DMX addresses of the others.
5. Only the COB under test should be connected or visible. **BLACKOUT** cuts all lights; **CLEAR** cancels the manual run without saving.

**Setting a value:** move the fader until the console displays the DMX value in the table. If you overshoot, move back slowly; the band edges below (50/51, 100/101, 150/151, 200/201) need the exact value, so check the display, not the fader position. If the console shows % instead of 0–255 for a channel, 1 % ≈ 2.55: 20 % ≈ 51, 40 % ≈ 102, 60 % ≈ 153, 80 % ≈ 204, and say so on the answer sheet.

**How to test a channel:** set the base state of the group once, then move **one** fader. Use both: (a) a **slow sweep** from 0 to 255, noting every value where something changes; (b) the **probe values** in the table — put the fader there and wait a few seconds (programs take time to show). Return to all-zero between groups, and whenever the light looks odd.

Write what you see in the last column. Short is fine: "steady", "flashing ~2 Hz", "fades red→green→blue, ~5 s per colour".

Do **not** use CH6–CH8 in real shows until these are answered — on sister models some of these channels start programs.

${GROUPS.map((g) => `## ${g.title}

${g.intro}

${groupTable(g)}
${groupExtra(g)}`).join('\n')}
## Answer sheet (photograph or send me this)

| Question | Answer |
| --- | --- |
| Unit shows | d001 / 4001 / other: |
| Did the console display 0–255 or %? Did any fader stay locked after disabling X/Y? | |
| Is CH6 a strobe? First DMX value that flashes: | |
| Does CH6 = 0 give steady light? | |
| Does CH7 change program speed? Which end is fast (0 or 255)? | |
| Bands of CH8 (first value of each behaviour): none / jump or select / gradual / pulse / sound | |
| Does the master gate colours (A10)? Does it dim programs (E3/E4)? | |
| Do manual R/G/B/W override a program (E1/E2)? | |
| Does CH6 strobe a program (E5/E6)? | |
| Sound mode in silence (E8): | |
| Anything that behaved differently from the manual: | |

With these answers I will rewrite the COB SPOT fixture definition properly (names and capability ranges for CH6–CH8) — it currently has CH7 as "UNKNOWN".

---

### Appendix — only if you ever test from a PC with QLC+

\`cob-tests.qxw\` has the same states as scenes on a Virtual Console page (eight channel sliders on the left, one button per test in a solo frame on the right; each button sets all eight channels). The fixture is patched at address 1 of Universe 1.
`;

fs.writeFileSync(path.join(__dirname, 'cob-tests.qxw'), workspace);
fs.writeFileSync(path.join(__dirname, 'COB-CHANNEL-TESTS.md'), md);
console.log(`wrote cob-tests.qxw (${ALL.length} scenes, ${GROUPS.length} groups) and COB-CHANNEL-TESTS.md`);
for (const g of GROUPS) console.log(`  ${g.title.padEnd(62)} ${g.tests.length} tests`);
