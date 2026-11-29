#!/usr/bin/env node
/*
  Generates the stage workspace for the auditorium truss (see layout below) plus a fixture definition for the
  MARK MOVILED BEAM 150, which is not in the QLC+ fixture library.

      node generate.js            ->  MARK-MOVILED-BEAM-150.qxf and stage.qxw   (next to this script)

  Edit CONFIG below (addresses, beam mode, order) and run it again.

  Truss, seen from the back of the room, left to right (from the photo + your description):
      COB COB BEAM COB COB BEAM [projector - not DMX] BEAM COB COB BEAM COB COB
*/
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const CONFIG = {
  author: 'generated from stage photo',
  // left to right; the projector is not a DMX fixture so it is simply left out
  layout: ['COB', 'COB', 'BEAM', 'COB', 'COB', 'BEAM', 'BEAM', 'COB', 'COB', 'BEAM', 'COB', 'COB'],
  universe: 0, // 0 = Universe 1
  cobFirstAddress: 1, // COBs are patched in order, 8 channels each (matches the existing cob.qxw: 1-64)
  beamFirstAddress: 65, // beams follow, in order
  beamMode: '16 CHANNEL', // one of MOVILED_MODES: '10 CHANNEL' | '12 CHANNEL' | '14 CHANNEL' | '16 CHANNEL' (set on the units' menu)
  grid: { width: 11, height: 4, depth: 6 }, // metres, 2D/3D view
  // Where every fixture hangs in the 3D view: position in mm (x along the truss, y height, z depth) and rotation in degrees
  // (rx / ry / rz), by kind and number (COB [1]..[8], MOVILED [1]..[4]). Read back from the stage.qxw saved in QLC+; edit the numbers
  // here to move or re-aim, then run the generator (it syncs this into a QLC+-saved file, see the merge notes below).
  placement: {
    COB: [
      { x: 1490, y: 3759, z: 6140, rx: 327 },
      { x: 2230.74, y: 3759, z: 6140, rx: 329 },
      { x: 3712.22, y: 3759, z: 6140, rx: 329 },
      { x: 4286.3, y: 3759, z: 6140, rx: 329 },
      { x: 6693.7, y: 3759, z: 6140, rx: 329 },
      { x: 7212.22, y: 3759, z: 6140, rx: 329 },
      { x: 8786.3, y: 3759, z: 6140, rx: 329 },
      { x: 9490, y: 3759, z: 6140, rx: 329 },
    ],
    BEAM: [
      { x: 2878.89, y: 3679, z: 6140, ry: 180 },
      { x: 4897.41, y: 3679, z: 6140, ry: 180 },
      { x: 6175.19, y: 3679, z: 6140, ry: 180 },
      { x: 8082.59, y: 3679, z: 6140, ry: 180 },
    ],
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const VERSION = '5.3.1';

/* ------------------------------------------------------------------ MARK COB SPOT 80
   Its fixture definition (MARK-COB-SPOT.qxf) is maintained by hand in QLC+'s fixture editor and is NOT generated here;
   only the channel indexes below are used, for the scenes. A reference copy lives next to this script. */
const COB = {
  manufacturer: 'MARK', model: 'COB SPOT 80', mode: '8 CHANNEL', channels: 8,
  ch: { intensity: 0, red: 1, green: 2, blue: 3, white: 4, flash: 5, unknown: 6, macro: 7 },
};

/* ------------------------------------------------------------------ MARK MOVILED BEAM 150
   From the manufacturer's manual (MOVILED BEAM 150 V1.2): 1 x 150 W white LED beam, 15 degree beam angle, pan 540 / tilt 270,
   285x490x230 mm, 7 kg, 250 W, 3-pin XLR, DMX modes of 10 / 12 / 14 / 16 channels.
   The owner's channel scheme (pan, pan fine, tilt, tilt fine, speed, dimmer, strobe, color, gobo 1, gobo 2, gobo 2 rotation, focus,
   triple split prism, prism rotation, program, reset) is the manual's 16CH mode, which is what the workspace uses.             */
// opts.preset = QLC+ capability preset (ColorMacro, GoboMacro, ...), opts.res1 = its resource (e.g. the colour for ColorMacro)
const cap = (min, max, text, opts = {}) => `   <Capability Min="${min}" Max="${max}"${opts.preset ? ` Preset="${opts.preset}"` : ''}${opts.res1 ? ` Res1="${opts.res1}"` : ''}>${esc(text)}</Capability>`;
const MOVILED_CHANNELS = {
  pan: { name: 'Pan', preset: 'PositionPan' },
  panFine: { name: 'Pan Fine', preset: 'PositionPanFine' },
  tilt: { name: 'Tilt', preset: 'PositionTilt' },
  tiltFine: { name: 'Tilt Fine', preset: 'PositionTiltFine' },
  speed: { name: 'Pan/Tilt Speed', group: 'Speed', caps: [cap(0, 255, 'Pan/tilt speed, fast to slow')] },
  dimmer: { name: 'Dimmer', preset: 'IntensityMasterDimmer' },
  strobe: { name: 'Strobe', group: 'Shutter', caps: [cap(0, 7, 'Open'), cap(8, 250, 'Strobe slow to fast', { preset: 'StrobeSlowToFast' }), cap(251, 255, 'Open')] },
  color: {
    name: 'Color', group: 'Colour', caps: [
      cap(0, 15, 'Open'), cap(16, 31, 'Red', { preset: 'ColorMacro', res1: '#ff0000' }), cap(32, 47, 'Green', { preset: 'ColorMacro', res1: '#00ff00' }), cap(48, 63, 'Yellow', { preset: 'ColorMacro', res1: '#ffff00' }),
      cap(64, 79, 'Blue', { preset: 'ColorMacro', res1: '#0000ff' }), cap(80, 95, 'Magenta', { preset: 'ColorMacro', res1: '#ff00ff' }), cap(96, 111, 'Amber', { preset: 'ColorMacro', res1: '#ffbf00' }), cap(112, 127, 'Cyan', { preset: 'ColorMacro', res1: '#00ffff' }),
      cap(128, 191, 'Color wheel clockwise, slow to fast'), cap(192, 255, 'Color wheel counter-clockwise, slow to fast'),
    ],
  },
  gobo1: {
    name: 'Gobo 1', group: 'Gobo', caps: [
      cap(0, 6, 'Open'), cap(7, 13, 'Gobo 1', { preset: 'GoboMacro' }), cap(14, 20, 'Gobo 2', { preset: 'GoboMacro' }), cap(21, 27, 'Gobo 3', { preset: 'GoboMacro' }), cap(28, 34, 'Gobo 4', { preset: 'GoboMacro' }), cap(35, 41, 'Gobo 5', { preset: 'GoboMacro' }),
      cap(42, 48, 'Gobo 6', { preset: 'GoboMacro' }), cap(49, 55, 'Gobo 7', { preset: 'GoboMacro' }), cap(56, 63, 'Gobo 8', { preset: 'GoboMacro' }),
      cap(64, 70, 'Gobo 8 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(71, 77, 'Gobo 7 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(78, 84, 'Gobo 6 shake, slow to fast', { preset: 'GoboShakeMacro' }),
      cap(85, 91, 'Gobo 5 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(92, 98, 'Gobo 4 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(99, 105, 'Gobo 3 shake, slow to fast', { preset: 'GoboShakeMacro' }),
      cap(106, 112, 'Gobo 2 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(113, 119, 'Gobo 1 shake, slow to fast', { preset: 'GoboShakeMacro' }), cap(120, 127, 'Open'),
      cap(128, 191, 'Wheel clockwise, slow to fast'), cap(192, 255, 'Wheel counter-clockwise, slow to fast'),
    ],
  },
  gobo2: {
    name: 'Gobo 2', group: 'Gobo', caps: [
      cap(0, 15, 'Open'), cap(16, 31, 'Rotating gobo 1', { preset: 'GoboMacro' }), cap(32, 47, 'Rotating gobo 2', { preset: 'GoboMacro' }), cap(48, 63, 'Rotating gobo 3', { preset: 'GoboMacro' }), cap(64, 79, 'Rotating gobo 4', { preset: 'GoboMacro' }),
      cap(80, 95, 'Rotating gobo 5', { preset: 'GoboMacro' }), cap(96, 127, 'Rotating gobo 6', { preset: 'GoboMacro' }),
      cap(128, 191, 'Wheel clockwise, slow to fast'), cap(192, 255, 'Wheel counter-clockwise, slow to fast'),
    ],
  },
  gobo2Rot: {
    name: 'Gobo 2 Rotation', group: 'Gobo', caps: [
      cap(0, 15, 'No function'), cap(16, 95, 'Index'), cap(96, 135, '90 degree rotation cycle'), cap(136, 155, '180 degree rotation cycle'),
      cap(156, 175, '270 degree rotation cycle'), cap(176, 215, 'Rotation clockwise, slow to fast'), cap(216, 255, 'Rotation counter-clockwise, slow to fast'),
    ],
  },
  focus: { name: 'Focus', preset: 'BeamFocusNearFar' },
  tripleSplit: { name: 'Triple Split', group: 'Prism', caps: [cap(0, 63, 'Open'), cap(64, 255, 'Prism (3 faces)')] },
  prismRot: {
    name: 'Prism Rotation', group: 'Prism', caps: [cap(0, 63, 'No function'), cap(64, 135, 'Clockwise, slow to fast'), cap(136, 255, 'Counter-clockwise, slow to fast')],
  },
  program: { name: 'Program', group: 'Effect', caps: [cap(0, 7, 'No function'), cap(8, 131, 'Auto mode'), cap(132, 255, 'Sound mode')] },
  reset: { name: 'Reset', group: 'Maintenance', caps: [cap(0, 249, 'No function'), cap(250, 253, 'Reset', { preset: 'ResetAll' }), cap(254, 255, 'No function')] },
};
const MOVILED_MODES = {
  '10 CHANNEL': ['pan', 'tilt', 'speed', 'dimmer', 'strobe', 'color', 'gobo1', 'focus', 'tripleSplit', 'prismRot'],
  '12 CHANNEL': ['pan', 'tilt', 'speed', 'dimmer', 'strobe', 'color', 'gobo1', 'gobo2', 'gobo2Rot', 'focus', 'tripleSplit', 'prismRot'],
  '14 CHANNEL': ['pan', 'panFine', 'tilt', 'tiltFine', 'speed', 'dimmer', 'strobe', 'color', 'gobo1', 'focus', 'tripleSplit', 'prismRot', 'program', 'reset'],
  '16 CHANNEL': ['pan', 'panFine', 'tilt', 'tiltFine', 'speed', 'dimmer', 'strobe', 'color', 'gobo1', 'gobo2', 'gobo2Rot', 'focus', 'tripleSplit', 'prismRot', 'program', 'reset'],
};
const BEAM_MODES = MOVILED_MODES;
const beamIndex = (key) => MOVILED_MODES[CONFIG.beamMode].indexOf(key);
const BEAM = { manufacturer: 'MARK', model: 'MOVILED BEAM 150', file: 'MARK-MOVILED-BEAM-150.qxf' };

/* Physical data straight from the manuals - the source of truth. If a definition in QLC+ differs (e.g. a spin box was scrolled by accident
   in the fixture editor), `node generate.js --fix-physical` puts these back; every run reports deviations.
     COB SPOT 80 manual V2.3:      100 W RGBW LED, 60 deg beam, 210x240x260 mm (W x H x D), 3.5 kg, 3-pin XLR, fixed head
     MOVILED BEAM 150 manual V1.2: 150 W white LED (250 W), 15 deg beam, 285x490x230 mm, 7 kg, 3-pin XLR, pan 540 / tilt 270
   Lumens are not given by either manual (0 = unknown). */
const MANUAL_PHYSICAL = {
  'MARK-COB-SPOT.qxf': ` <Physical>
  <Bulb Type="LED" Lumens="0" ColourTemperature="0"/>
  <Dimensions Weight="3.5" Width="210" Height="240" Depth="260"/>
  <Lens Name="Other" DegreesMin="60" DegreesMax="60"/>
  <Focus Type="Fixed" PanMax="0" TiltMax="0"/>
  <Technical PowerConsumption="100" DmxConnector="3-pin"/>
 </Physical>`,
  [BEAM.file]: ` <Physical>
  <Bulb Type="LED" Lumens="0" ColourTemperature="0"/>
  <Dimensions Weight="7" Width="285" Height="490" Depth="230"/>
  <Lens Name="Other" DegreesMin="15" DegreesMax="15"/>
  <Focus Type="Head" PanMax="540" TiltMax="270"/>
  <Technical PowerConsumption="250" DmxConnector="3-pin"/>
 </Physical>`,
};

function beamDefinition() {
  const channels = Object.values(MOVILED_CHANNELS).map((c) => {
    if (c.preset) return `  <Channel Name="${esc(c.name)}" Preset="${c.preset}"/>`;
    return `  <Channel Name="${esc(c.name)}">\n   <Group Byte="0">${c.group}</Group>\n${c.caps.join('\n')}\n  </Channel>`;
  });
  const modes = Object.entries(MOVILED_MODES).map(([name, keys]) =>
    `  <Mode Name="${name}">\n${keys.map((k, i) => `   <Channel Number="${i}">${esc(MOVILED_CHANNELS[k].name)}</Channel>`).join('\n')}\n  </Mode>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE FixtureDefinition>
<FixtureDefinition xmlns="http://www.qlcplus.org/FixtureDefinition">
 <Creator>
  <Name>Q Light Controller Plus</Name>
  <Version>${VERSION}</Version>
  <Author>${esc(CONFIG.author)}</Author>
 </Creator>
 <Manufacturer>${BEAM.manufacturer}</Manufacturer>
 <Model>${BEAM.model}</Model>
 <Type>Moving Head</Type>
${channels.join('\n')}
${modes.join('\n')}
${MANUAL_PHYSICAL[BEAM.file]}
</FixtureDefinition>
`;
}

/* ------------------------------------------------------------------ patch */
// `pos` = physical position on the truss, left to right (used for the 2D view and the left/right groups).
// Fixture ids - and so the keypad's OF numbers (id + 1) - are the order they appear in QLC+: all COBs first, then the beams.
let cobN = 0, beamN = 0;
const physical = CONFIG.layout.map((kind, pos) => {
  if (kind === 'COB') {
    const n = ++cobN;
    return { pos, kind, n, name: `COB SPOT 80 [${n}]`, manufacturer: COB.manufacturer, model: COB.model, mode: COB.mode, channels: COB.channels,
      address: CONFIG.cobFirstAddress - 1 + (n - 1) * COB.channels };
  }
  const n = ++beamN;
  const channels = MOVILED_MODES[CONFIG.beamMode].length;
  return { pos, kind, n, name: `MOVILED BEAM 150 [${n}]`, manufacturer: BEAM.manufacturer, model: BEAM.model, mode: CONFIG.beamMode, channels,
    address: CONFIG.beamFirstAddress - 1 + (n - 1) * channels };
});
const fixtures = [...physical.filter((f) => f.kind === 'COB'), ...physical.filter((f) => f.kind === 'BEAM')].map((f, id) => ({ ...f, id }));
const byPosition = [...fixtures].sort((a, b) => a.pos - b.pos);
// sanity: no overlapping addresses
const used = new Map();
for (const f of fixtures) for (let a = f.address; a < f.address + f.channels; a++) {
  if (used.has(a)) throw new Error(`address ${a + 1} used by both ${used.get(a)} and ${f.name}`);
  if (a > 511) throw new Error(`${f.name} does not fit in the universe`);
  used.set(a, f.name);
}

const fixtureXml = fixtures.map((f) => ` <Fixture>
  <Manufacturer>${esc(f.manufacturer)}</Manufacturer>
  <Model>${esc(f.model)}</Model>
  <Mode>${esc(f.mode)}</Mode>
  <ID>${f.id}</ID>
  <Name>${esc(f.name)}</Name>
  <Universe>${CONFIG.universe}</Universe>
  <Address>${f.address}</Address>
  <Channels>${f.channels}</Channels>
 </Fixture>`).join('\n');

/* ------------------------------------------------------------------ groups */
const groupDefs = [
  ['All', fixtures],
  ['COB SPOTS', fixtures.filter((f) => f.kind === 'COB')],
  ['BEAMS', fixtures.filter((f) => f.kind === 'BEAM')],
  ['Stage left', byPosition.slice(0, byPosition.length / 2)],
  ['Stage right', byPosition.slice(byPosition.length / 2)],
];
const groupXml = groupDefs.map(([name, list], gid) => ` <FixtureGroup ID="${gid}">
  <Name>${esc(name)}</Name>
  <Size X="${list.length}" Y="1"/>
${list.map((f, x) => `  <Head X="${x}" Y="0" Fixture="${f.id}">0</Head>`).join('\n')}
 </FixtureGroup>`).join('\n');

/* ------------------------------------------------------------------ scenes (channel,value pairs per fixture) */
const cobs = fixtures.filter((f) => f.kind === 'COB');
const beams = fixtures.filter((f) => f.kind === 'BEAM');
const pairs = (obj) => Object.entries(obj).flatMap(([c, v]) => [c, v]).join(',');
const scene = (name, cobVals, beamVals) => ({ name, cobVals, beamVals });
const scenes = [
  scene('All off', { [COB.ch.intensity]: 0 }, { [beamIndex('dimmer')]: 0 }),
  scene('COB white', { [COB.ch.intensity]: 255, [COB.ch.red]: 0, [COB.ch.green]: 0, [COB.ch.blue]: 0, [COB.ch.white]: 255 }, null),
  scene('COB warm', { [COB.ch.intensity]: 255, [COB.ch.red]: 255, [COB.ch.green]: 150, [COB.ch.blue]: 40, [COB.ch.white]: 90 }, null),
  scene('COB cool', { [COB.ch.intensity]: 255, [COB.ch.red]: 60, [COB.ch.green]: 120, [COB.ch.blue]: 255, [COB.ch.white]: 120 }, null),
  scene('COB red', { [COB.ch.intensity]: 255, [COB.ch.red]: 255, [COB.ch.green]: 0, [COB.ch.blue]: 0, [COB.ch.white]: 0 }, null),
  // The beams' strobe/color value ranges are not known, so scenes only drive the dimmer (and never the shutter).
  scene('Beams on', null, { [beamIndex('dimmer')]: 255 }),
];
const sceneXml = scenes.map((s, id) => {
  const vals = [];
  if (s.cobVals) for (const f of cobs) vals.push(`  <FixtureVal ID="${f.id}">${pairs(s.cobVals)}</FixtureVal>`);
  if (s.beamVals) for (const f of beams) vals.push(`  <FixtureVal ID="${f.id}">${pairs(s.beamVals)}</FixtureVal>`);
  return ` <Function ID="${id}" Type="Scene" Name="${esc(s.name)}" Path="Stage">
  <Speed FadeIn="0" FadeOut="0" Duration="0"/>
${vals.join('\n')}
 </Function>`;
}).join('\n');

/* ------------------------------------------------------------------ 2D view */
const numStr = (v) => String(Number(Number(v).toFixed(2)));
function fxItem(f) {
  const p = CONFIG.placement[f.kind][f.n - 1];
  if (!p) throw new Error(`no placement for ${f.name}`);
  const attrs = [['XPos', p.x], ['YPos', p.y], ['ZPos', p.z], ['XRot', p.rx], ['YRot', p.ry], ['ZRot', p.rz]].filter(([, v]) => v !== undefined && v !== 0);
  return `  <FxItem ID="${f.id}" ${attrs.map(([k, v]) => `${k}="${numStr(v)}"`).join(' ')}/>`;
}
const monitorXml = ` <Monitor DisplayMode="0" ShowLabels="0">
  <Font>Arial,12,-1,5,400,0,0,0,0,0,0,0,0,0,0,1</Font>
  <ChannelStyle>0</ChannelStyle>
  <ValueStyle>0</ValueStyle>
  <Grid Width="${CONFIG.grid.width}" Height="${CONFIG.grid.height}" Depth="${CONFIG.grid.depth}" Units="0" POV="1"/>
${fixtures.map(fxItem).join('\n')}
 </Monitor>`;

/* ------------------------------------------------------------------ virtual console */
const bg = '<Appearance>\n      <BackgroundColor>4282664004</BackgroundColor>\n     </Appearance>';
let vcId = 1;
const slider = (caption, x, list, chIndex) => `    <Slider Caption="${esc(caption)}" ID="${vcId++}" WidgetStyle="Slider" InvertedAppearance="false">
     <WindowState Visible="True" X="${x}" Y="20" Width="75" Height="230"/>
     ${bg}
     <SliderMode ValueDisplayStyle="Exact">Level</SliderMode>
     <Level LowLimit="0" HighLimit="255" Value="0">
${list.map((f) => `      <Channel Fixture="${f.id}">${chIndex}</Channel>`).join('\n')}
     </Level>
    </Slider>`;
const sceneButton = (caption, fnId, x, y) => `    <Button Caption="${esc(caption)}" ID="${vcId++}">
     <WindowState Visible="True" X="${x}" Y="${y}" Width="85" Height="85"/>
     ${bg}
     <Function ID="${fnId}"/>
     <Action>Toggle</Action>
    </Button>`;
const widgets = [
  slider('COB master', 20, cobs, COB.ch.intensity),
  slider('Beam master', 115, beams, beamIndex('dimmer')),
  ...scenes.map((s, i) => sceneButton(s.name, i, 225 + (i % 4) * 95, 20 + Math.floor(i / 4) * 95)),
];
const frame = (caption, id, kids) => `   <Frame Caption="${caption}" ID="${id}">
    <Appearance>
     <Font>Roboto Condensed,16,-1,5,400,0,0,0,0,0,0,0,0,0,0,1</Font>
    </Appearance>
    <WindowState Visible="True" X="0" Y="0" Width="1920" Height="1080"/>
    <AllowResize>False</AllowResize>
    <ShowHeader>False</ShowHeader>
    <ShowEnableButton>True</ShowEnableButton>
    <Collapsed>False</Collapsed>
    <Disabled>False</Disabled>
${kids}
   </Frame>`;
const vcXml = ` <VirtualConsole>\n${frame('Stage', 0, widgets.join('\n'))}\n </VirtualConsole>`;

/* ------------------------------------------------------------------ workspace */
const workspace = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE Workspace>
<Workspace xmlns="http://www.qlcplus.org/Workspace" CurrentWindow="VirtualConsole">
 <Creator>
  <Name>Q Light Controller Plus</Name>
  <Version>${VERSION}</Version>
  <Author>${esc(CONFIG.author)}</Author>
 </Creator>
 <Engine>
  <InputOutputMap>
   <BeatGenerator BeatType="Internal" BPM="120"/>
   <Universe Name="Universe 1" ID="0"/>
  </InputOutputMap>
${fixtureXml}
${groupXml}
${sceneXml}
${monitorXml}
 </Engine>
${vcXml}
</Workspace>
`;

const out = (f, s) => { fs.writeFileSync(path.join(__dirname, f), s); console.log('wrote', f); };
out(BEAM.file, beamDefinition());
/* ------------------------------------------------------------------ merging into a workspace saved from QLC+
   If stage.qxw was saved by QLC+ (its Author is no longer ours) it may hold edits made in the app, so it is never regenerated
   from scratch. Instead the generator edits it in place:

     always      3D layout of our fixtures (XPos/YPos/ZPos/XRot/YRot/ZRot) is set from CONFIG  - CONFIG owns the geometry
                 fixtures / groups that are missing are added
     --update-patch   also rewrite existing fixtures (name, mode, address) and same-named groups from CONFIG
     never       scenes, Virtual Console, universes / I/O, window state, anything else in the file

   --dry-run  only report what would change        --fresh  write stage.generated.qxw instead of merging              */
const ARGS = process.argv.slice(2);
const has = (flag) => ARGS.includes(flag);

function mergeWorkspace(existing, { updatePatch }) {
  const nl = existing.includes('\r\n') ? '\r\n' : '\n';
  let text = existing.replace(/\r\n/g, '\n');
  const log = [];
  const squash = (s) => s.replace(/\s+/g, '');
  const indentAt = (idx) => text.slice(text.lastIndexOf('\n', idx - 1) + 1, idx).match(/^ */)[0];
  // generated blocks are indented one space; move them to the indentation used in the file (QLC+ uses two)
  const shift = (block, indent) => block.split('\n').map((l) => ' '.repeat(Math.max(0, indent.length - 1)) + l).join('\n').replace(/^ */, '');

  const findBlock = (tag, id) => {
    const re = new RegExp(`<${tag}(?: [^>]*)?>[\\s\\S]*?</${tag}>`, 'g');
    for (const m of text.matchAll(re)) {
      const head = m[0].slice(0, m[0].indexOf('>') + 1);
      const bid = tag === 'Fixture' ? (/<ID>(\d+)<\/ID>/.exec(m[0]) || [])[1] : (/ ID="(\d+)"/.exec(head) || [])[1];
      if (bid === String(id)) return { start: m.index, end: m.index + m[0].length, text: m[0] };
    }
    return null;
  };
  const insertAfterLast = (closeTag, fallbackClose, block) => {
    let at = text.lastIndexOf(closeTag);
    let len = closeTag.length;
    if (at < 0) { at = text.lastIndexOf(fallbackClose); len = fallbackClose.length; }
    if (at < 0) return false;
    const indent = indentAt(at); // closing tags sit on their own line, at the same indentation as the opening tag
    text =text.slice(0, at + len) + '\n' + indent + shift(block, indent) + text.slice(at + len);
    return true;
  };

  // ---- fixtures (patch)
  for (const m of fixtureXml.matchAll(/ <Fixture>[\s\S]*?<\/Fixture>/g)) {
    const id = /<ID>(\d+)<\/ID>/.exec(m[0])[1];
    const name = /<Name>(.*?)<\/Name>/.exec(m[0])[1];
    const cur = findBlock('Fixture', id);
    if (!cur) {
      if (insertAfterLast('</Fixture>', '</InputOutputMap>', m[0])) log.push(`+ fixture ${id} "${name}" was missing, added`);
    } else if (updatePatch && squash(cur.text) !== squash(m[0])) {
      text = text.slice(0, cur.start) + shift(m[0], indentAt(cur.start)) + text.slice(cur.end);
      log.push(`~ fixture ${id} "${name}" patch updated`);
    }
  }

  // ---- groups
  for (const m of groupXml.matchAll(/ <FixtureGroup ID="(\d+)">[\s\S]*?<\/FixtureGroup>/g)) {
    const id = m[1];
    const name = /<Name>(.*?)<\/Name>/.exec(m[0])[1];
    const cur = findBlock('FixtureGroup', id);
    if (!cur) {
      if (insertAfterLast('</FixtureGroup>', '</Fixture>', m[0])) log.push(`+ group ${id} "${name}" was missing, added`);
    } else if (updatePatch) {
      const curName = (/<Name>(.*?)<\/Name>/.exec(cur.text) || [])[1];
      if (curName !== name) log.push(`! group ${id} is "${curName}" in the file (expected "${name}"), left alone`);
      else if (squash(cur.text) !== squash(m[0])) {
        text = text.slice(0, cur.start) + shift(m[0], indentAt(cur.start)) + text.slice(cur.end);
        log.push(`~ group ${id} "${name}" updated`);
      }
    }
  }

  // ---- 3D / 2D layout (always)
  const GEO = ['XPos', 'YPos', 'ZPos', 'XRot', 'YRot', 'ZRot'];
  const attrsOf = (tagText) => [...tagText.matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]);
  const num = (v) => String(Number(Number(v).toFixed(2)));
  if (!/<Monitor[\s>]/.test(text)) log.push('! no <Monitor> section in the file, layout not merged');
  else {
    for (const m of monitorXml.matchAll(/<FxItem [^>]*\/>/g)) {
      const want = new Map(attrsOf(m[0]));
      const id = want.get('ID');
      const mon = /<Monitor[^>]*>[\s\S]*?<\/Monitor>/.exec(text);
      const re = new RegExp(`<FxItem ID="${id}"[^>]*/>`);
      const found = re.exec(mon[0]);
      const newAttrs = (existingAttrs) => {
        const keep = existingAttrs.filter(([k]) => k !== 'ID' && !GEO.includes(k));
        const geo = GEO.filter((k) => want.has(k)).map((k) => [k, num(want.get(k))]);
        return `<FxItem ${[['ID', id], ...keep, ...geo].map(([k, v]) => `${k}="${v}"`).join(' ')}/>`;
      };
      if (!found) {
        const lastFx = mon[0].lastIndexOf('<FxItem ');
        const closeIdx = mon.index + (lastFx >= 0 ? mon[0].indexOf('/>', lastFx) + 2 : mon[0].indexOf('>') + 1);
        text = text.slice(0, closeIdx) + '\n' + indentAt(mon.index + Math.max(lastFx, 0)).replace(/^$/, '  ') + newAttrs([]) + text.slice(closeIdx);
        log.push(`+ layout entry for fixture ${id} was missing, added`);
        continue;
      }
      const cur = new Map(attrsOf(found[0]));
      const differs = GEO.some((k) => (want.has(k) ? num(want.get(k)) : '') !== (cur.has(k) ? num(cur.get(k)) : ''));
      if (differs) {
        const fmt = (mp) => GEO.filter((k) => mp.has(k)).map((k) => `${k.replace('Position', 'P')}=${num(mp.get(k))}`).join(' ');
        const abs = mon.index + found.index;
        text = text.slice(0, abs) + newAttrs(attrsOf(found[0])) + text.slice(abs + found[0].length);
        log.push(`~ fixture ${id} layout: ${fmt(cur)}  ->  ${fmt(want)}`);
      }
    }
  }
  return { text: text.replace(/\n/g, nl), changed: log.some((l) => !l.startsWith('!')), log };
}

{
  const target = path.join(__dirname, 'stage.qxw');
  const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  const savedFromQlc = existing && !existing.includes(CONFIG.author);
  if (!savedFromQlc) {
    if (has('--dry-run')) console.log('dry run: stage.qxw would be (re)generated from scratch');
    else out('stage.qxw', workspace);
  } else if (has('--fresh')) {
    out('stage.generated.qxw', workspace);
    console.log('--fresh: stage.qxw (saved from QLC+) left untouched, fresh result is in stage.generated.qxw');
  } else {
    const r = mergeWorkspace(existing, { updatePatch: has('--update-patch') });
    console.log(`stage.qxw was saved from QLC+ - merging in place${has('--update-patch') ? ' (including the fixture patch)' : ''}:`);
    console.log(r.log.length ? r.log.map((l) => '  ' + l).join('\n') : '  already up to date');
    console.log('  not touched: scenes, Virtual Console, universes / I/O and everything else in the file');
    if (r.changed && !has('--dry-run')) {
      fs.mkdirSync(path.join(__dirname, 'backup'), { recursive: true });
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const bak = `backup/stage.before-merge-${stamp}.qxw`;
      fs.writeFileSync(path.join(__dirname, bak), existing);
      fs.writeFileSync(target, r.text);
      console.log(`  wrote stage.qxw (previous version kept as ${bak})`);
    } else if (r.changed) console.log('  dry run: nothing written');
  }
}

console.log('\nPatch (universe ' + (CONFIG.universe + 1) + '):');
for (const f of fixtures) console.log(`  #${String(f.id + 1).padStart(2)}  ${f.name.padEnd(18)} ${String(f.address + 1).padStart(3)}-${String(f.address + f.channels).padEnd(3)} (${f.channels}ch, ${f.mode})`);

/* ------------------------------------------------------------------ physical data check / fix */
{
  const argValue = (flag) => { const i = ARGS.indexOf(flag); return i >= 0 ? ARGS[i + 1] : undefined; };
  const userDir = argValue('--fixtures-dir') || path.join(os.homedir(), 'QLC+', 'Fixtures');
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const report = [];
  for (const [label, dir] of [['stage-config', __dirname], ['QLC+ user fixtures', userDir]]) {
    for (const [name, block] of Object.entries(MANUAL_PHYSICAL)) {
      const target = path.join(dir, name);
      if (!fs.existsSync(target)) continue;
      const raw = fs.readFileSync(target, 'utf8');
      const text = raw.replace(/\r\n/g, '\n');
      const m = /^ *<Physical>[\s\S]*?<\/Physical>/m.exec(text);
      if (!m) { report.push(`  ! ${label}/${name}: no <Physical> block`); continue; }
      if (norm(m[0]) === norm(block)) { report.push(`  ok ${label}/${name}`); continue; }
      if (!has('--fix-physical')) { report.push(`  ! ${label}/${name}: physical data differs from the manual (run: node generate.js --fix-physical)`); continue; }
      fs.mkdirSync(path.join(__dirname, 'backup'), { recursive: true });
      fs.writeFileSync(path.join(__dirname, 'backup', `${name}.${label === 'stage-config' ? 'ref' : 'installed'}-before-physical-${stamp}`), raw);
      let out = text.replace(m[0], () => block);
      if (raw.includes('\r\n')) out = out.replace(/\n/g, '\r\n');
      fs.writeFileSync(target, out);
      report.push(`  fixed ${label}/${name}: physical data restored from the manual (old file kept in backup/)`);
    }
  }
  console.log('\nPhysical data vs the manuals' + (has('--dry-run') ? '' : '') + ':');
  console.log(report.join('\n'));
}
