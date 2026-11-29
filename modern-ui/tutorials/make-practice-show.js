#!/usr/bin/env node
// Builds tutorials/practice-show.qxw: a copy of the stage project with the colour transitions of the practice show
// laid out against practice-song.wav (120 BPM, 40 s). stage.qxw itself is never modified.
//
//   node tutorials/make-practice-show.js
//
// What it does to the copy:
//   * keeps your scenes (Warm, Blue, White, Red, Green, Strobe, Beams on, the Circle EFX, the song) and only sets the
//     fade times of Blue, White and Warm
//   * adds the scenes for the drop (Drop red / magenta / cyan / amber) and Warm outro
//   * turns "Colour chase" into a time based chaser, one colour per bar with a half second crossfade
//   * fills the tracks of "Practice Show" (see the TIMELINE below)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'stage-config', 'stage.qxw');
const out = path.join(__dirname, 'practice-show.qxw');

const raw = fs.readFileSync(src, 'utf8');
const crlf = raw.includes('\r\n');
let t = raw.replace(/\r\n/g, '\n');

const block = (id) => {
  const s = t.indexOf(`<Function ID="${id}" `);
  if (s < 0) throw new Error(`function ${id} not found in the stage project`);
  const e = t.indexOf('</Function>', s) + '</Function>'.length;
  return [s, e];
};
const replaceFunction = (id, xml) => { const [s, e] = block(id); t = t.slice(0, s) + xml + t.slice(e); };
const setFades = (id, fadeIn, fadeOut) => {
  const [s, e] = block(id);
  const fn = t.slice(s, e).replace(/<Speed FadeIn="\d+" FadeOut="\d+" Duration="(\d+)"\/>/, `<Speed FadeIn="${fadeIn}" FadeOut="${fadeOut}" Duration="$1"/>`);
  t = t.slice(0, s) + fn + t.slice(e);
};
for (const id of [5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16]) block(id); // everything we build on is there

// ---- scenes. The COB spots are fixtures 0..7 (8 channels: 0 master, 1 red, 2 green, 3 blue, 4 white, 5 strobe)
const cob = [0, 1, 2, 3, 4, 5, 6, 7];
const scene = (id, name, fadeIn, fadeOut, values) =>
  `<Function ID="${id}" Type="Scene" Name="${name}">
   <Speed FadeIn="${fadeIn}" FadeOut="${fadeOut}" Duration="0"/>
${cob.map((f) => `   <FixtureVal ID="${f}">${values}</FixtureVal>`).join('\n')}
   <FixtureGroup ID="1"/>
  </Function>`;

// a scene fades in when it starts and out when its item ends: the old colour fading out while the next one fades in is the crossfade
setFades(10, 2000, 500);  // Blue:   2 s crossfade in from the warm; a short fade out, or it tints the first red of the chase
setFades(11, 2000, 0);    // White:  the riser, then gone the instant the drop hits
setFades(12, 4000, 2000); // Warm:   slow start

const newScenes = [
  scene(17, 'Drop red', 0, 500, '0,255,1,255'),                // the hard cut on the drop
  scene(18, 'Drop magenta', 500, 500, '0,255,1,255,3,255'),
  scene(19, 'Drop cyan', 500, 500, '0,255,2,255,3,255'),
  scene(20, 'Drop amber', 500, 0, '0,255,1,255,2,120'),        // fade out 0: dark the instant the music drops out
  scene(21, 'Warm outro', 2000, 4000, '0,255,1,255,2,150,3,40,4,90'),
  // The strobe channel is not an intensity channel: it keeps its last value when the Strobe scene ends, so a scene has
  // to put it back (COB spots: channel 5, beams: channel 6)
  `<Function ID="22" Type="Scene" Name="Strobe off">
   <Speed FadeIn="0" FadeOut="0" Duration="0"/>
${cob.map((f) => `   <FixtureVal ID="${f}">5,0</FixtureVal>`).join('\n')}
${[8, 9, 10, 11].map((f) => `   <FixtureVal ID="${f}">6,0</FixtureVal>`).join('\n')}
   <FixtureGroup ID="1"/>
   <FixtureGroup ID="2"/>
  </Function>`,
].join('\n  ');
{
  const [, e] = block(16);
  t = t.slice(0, e) + '\n  ' + newScenes + t.slice(e);
}

// ---- the chase of the build: red, green, blue, one per bar (2 s), half a second crossfade
replaceFunction(13, `<Function ID="13" Type="Chaser" Name="Colour chase">
   <Speed FadeIn="500" FadeOut="500" Duration="2000"/>
   <Direction>Forward</Direction>
   <RunOrder>Loop</RunOrder>
   <SpeedModes FadeIn="Common" FadeOut="Common" Duration="Common"/>
   <Step Number="0" FadeIn="500" Hold="1500" FadeOut="500">9</Step>
   <Step Number="1" FadeIn="500" Hold="1500" FadeOut="500">14</Step>
   <Step Number="2" FadeIn="500" Hold="1500" FadeOut="500">10</Step>
  </Function>`);

// ---- TIMELINE (milliseconds; 120 BPM: 1 beat = 500, 1 bar = 2000)
//  id = the function, color = the block on the timeline
const item = (id, start, end, color) => `<ShowFunction ID="${id}" StartTime="${start}" Duration="${end - start}" Color="${color}"/>`;
const tracks = [
  ['Practice Song', [item(6, 0, 40000, '#608053')]],
  ['Colors', [
    item(12, 0, 4000, '#c98a4b'),         // 0:00  warm fades in over 4 s
    item(10, 4000, 8000, '#3a6fd8'),      // 0:04  blue, 2 s crossfade from the warm (the hats start)
    item(13, 8000, 14000, '#8a5fd0'),     // 0:08  red, green, blue: one per bar
    item(11, 14000, 16000, '#cfcfcf'),    // 0:14  white rises with the riser, gone at the drop
    item(17, 16000, 20000, '#d84a4a'),    // 0:16  THE DROP: hard cut to red
    item(18, 20000, 24000, '#c24ad0'),    // 0:20  magenta  \
    item(19, 24000, 28000, '#3ac7d8'),    // 0:24  cyan      > half second crossfades on the chord changes
    item(20, 28000, 32000, '#d8a03a'),    // 0:28  amber    /   ends dead on 0:32 where the music drops out
    item(21, 32500, 36000, '#c98a4b'),    // 0:32.5 warm outro, after half a second of black (a scene fades in from what is lit now): in 2 s, out 4 s, dark right on 0:40
  ]],
  ['Beams', [item(5, 4000, 32000, '#5b8def')]],
  ['Flashes', [
    item(16, 16000, 18000, '#e8e8e8'),    // 0:16  strobe for one bar
    item(22, 18000, 18500, '#8a8a8a'),    // 0:18  strobe off again
  ]],
  ['Movement', [item(15, 4000, 32000, '#3ab38a')]],   // the beams circle from 0:04 to 0:32
];
replaceFunction(7, `<Function ID="7" Type="Show" Name="Practice Show">
   <TimeDivision Type="BPM_4_4" BPM="120"/>
${tracks.map(([name, items], i) => `   <Track ID="${i}" Name="${name}" isMute="0"${items.length ? `>\n    ${items.join('\n    ')}\n   </Track>` : '/>'}`).join('\n')}
  </Function>`);

fs.writeFileSync(out, crlf ? t.replace(/\n/g, '\r\n') : t);
console.log('wrote', out);
