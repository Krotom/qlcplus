#!/usr/bin/env node
/*
  Mock QLC+ web server for developing / demoing the UI without QLC+ (and without touching real lights).
  Implements just enough of the real server: /vc.json, /config, /simpleDesk, /loadProject, /loadFixture and the
  /qlcplusWS websocket protocol, with a demo project containing every Virtual Console widget type.

    node dev/mock-qlc.js [port]        (default 9998)   then:   node server.js --qlc http://localhost:9998
*/
'use strict';
const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.argv.find((a) => /^\d+$/.test(a))) || 9998;
// --stock: behave like an unpatched QLC+ (no fixture/universe info calls), to test the .qxw fallback
const STOCK = process.argv.includes('--stock');

/* Fixture / universe info API, same payload formats as webaccess/src/webaccessbase.cpp (handleInfoApiCommand). */
const FIXTURES = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: i, name: `Par ${i + 1}`, manufacturer: 'Acme', model: 'LED Par', mode: '4 Channel', type: 'Color Changer', universe: 1, address: i * 4 + 1, channels: 4,
    chans: [['Dimmer', 'Intensity', ''], ['Red', 'Intensity', '#FF0000'], ['Green', 'Intensity', '#00FF00'], ['Blue', 'Intensity', '#0000FF']] })),
  { id: 9, name: 'Strobe 1 (overlaps the first pars)', manufacturer: 'Acme', model: 'Flasher', mode: '4 Channel', type: 'Strobe', universe: 1, address: 3, channels: 4,
    chans: [['Dimmer', 'Intensity', ''], ['Rate', 'Speed', ''], ['Mode', 'Shutter', ''], ['Duration', 'Speed', '']] },
  { id: 8, name: 'Mover 1', manufacturer: 'Acme', model: 'Spot 250', mode: '16 Channel', type: 'Moving Head', universe: 2, address: 1, channels: 16,
    chans: Array.from({ length: 16 }, (_, i) => [`Channel ${i + 1}`, i === 0 ? 'Pan' : i === 2 ? 'Tilt' : 'Intensity', '']) },
];
function infoApi(cmd, p) {
  const fx = (id) => FIXTURES.find((f) => f.id === Number(id));
  switch (cmd) {
    case 'getFixturesNumber': return String(FIXTURES.length);
    case 'getFixturesList': return FIXTURES.map((f) => [f.id, f.name, f.universe, f.address, f.channels].join('|')).join('|');
    case 'getFixtureInfo': { const f = fx(p[2]); return f ? [f.id, f.name, f.manufacturer, f.model, f.mode, f.type, f.universe, f.address, f.channels].join('|') : ''; }
    case 'getFixtureChannels': { const f = fx(p[2]); return f ? f.chans.map((c, i) => [i + 1, ...c].join('|')).join('|') : ''; }
    case 'getFixtureForAddress': {
      const u = Number(p[2]), a = Number(p[3]);
      const f = FIXTURES.find((x) => x.universe === u && a >= x.address && a < x.address + x.channels);
      return f ? `${f.id}|${a - f.address + 1}` : '-1|0';
    }
    case 'getUniversesNumber': return '4';
    case 'getUniversesList': return [1, 2, 3, 4].map((n) => `${n}|Universe ${n}`).join('|');
    case 'getFixtureGroupsList': return '0|Pars|0,1,2,3,4,5,6,7|1|Movers|8|2|Front wash|0,1,2,3';
    default: return null;
  }
}
const dmx = new Uint8Array(512 * 4);
const override = new Uint8Array(512 * 4);
const state = {}; // widget id -> state bag

/* ------------------------------------------------------------ demo project */
const base = (id, typeId, type, x, y, w, h, extra = {}) => ({
  id, typeId, type, page: 0, caption: type, geometry: { x, y, w, h }, disabled: false, visible: true, muted: false, solo: false, silenced: false,
  bgColor: '#323232', fgColor: '#ffffff', bgImage: '', font: { family: 'Roboto Condensed', pointSize: 16, pixelSize: -1, bold: false, italic: false, weight: 400 }, ...extra,
});
function demoVC() {
  const kids = [
    base(1, 8, 'Label', 30, 24, 520, 50, { caption: 'Main stage', bgColor: '#333333', font: { family: 'Roboto Condensed', pointSize: 26, bold: true } }),
    base(2, 1, 'Button', 30, 90, 150, 100, { caption: 'Warm wash', actionType: 0, state: 0 }),
    base(3, 1, 'Button', 195, 90, 150, 100, { caption: 'Cool wash', actionType: 0, state: 255, bgColor: '#1f4fd8' }),
    base(4, 1, 'Button', 360, 90, 150, 100, { caption: 'Strobe', actionType: 1, state: 0, bgColor: '#d83a3a' }),
    base(5, 1, 'Button', 30, 205, 150, 80, { caption: 'Blackout', actionType: 2, state: 0 }),
    base(6, 1, 'Button', 195, 205, 150, 80, { caption: 'Stop all', actionType: 3, state: 0 }),
    base(7, 1, 'Button', 360, 205, 150, 80, { caption: 'Monitoring', actionType: 0, state: 127, bgColor: '#2f8f4e' }),
    base(10, 2, 'Slider', 30, 310, 110, 330, { caption: 'Dimmer', value: 128, rangeLow: 0, rangeHigh: 255, valueDisplay: 'Percentage', sliderMode: 'Level', widgetStyle: 'Slider', inverted: false, monitor: true, isOverriding: false, clickAndGoType: 'None' }),
    base(11, 2, 'Slider', 155, 310, 110, 330, { caption: 'Submaster', value: 200, rangeLow: 0, rangeHigh: 255, valueDisplay: 'Percentage', sliderMode: 'Submaster', widgetStyle: 'Slider', monitor: false, clickAndGoType: 'None' }),
    base(12, 2, 'Slider', 280, 310, 110, 330, { caption: 'Gobo wheel', value: 40, rangeLow: 0, rangeHigh: 255, valueDisplay: 'Value', sliderMode: 'Level', widgetStyle: 'Slider', clickAndGoType: 'Preset', cngPresets: [
      { name: 'Open', min: 0, max: 9, value: 0 }, { name: 'Red', min: 10, max: 19, value: 10, color1: '#e22' }, { name: 'Blue/Green', min: 20, max: 29, value: 20, color1: '#26e', color2: '#2c6' }, { name: 'Dots', min: 30, max: 59, value: 40 }] }),
    base(13, 2, 'Slider', 405, 310, 110, 330, { caption: 'Colour', value: 0, rangeLow: 0, rangeHigh: 255, widgetStyle: 'Slider', clickAndGoType: 'Colors', cngPrimaryColor: '#ff8800', cngSecondaryColor: '#000000' }),
    base(14, 2, 'Slider', 30, 660, 150, 190, { caption: 'Master (knob)', value: 90, rangeLow: 0, rangeHigh: 255, valueDisplay: 'Percentage', sliderMode: 'GrandMaster', widgetStyle: 'Knob', clickAndGoType: 'None' }),
    base(15, 2, 'Slider', 195, 660, 150, 190, { caption: 'Inverted', value: 60, rangeLow: 0, rangeHigh: 255, widgetStyle: 'Slider', inverted: true, clickAndGoType: 'None' }),
    base(20, 3, 'XYPad', 560, 24, 420, 380, { caption: 'Movers', position: { x: 128, y: 128 }, horizontalRange: { min: 20, max: 235 }, verticalRange: { min: 0, max: 255 }, activePresetId: 1,
      presetsList: [{ id: 1, name: 'Centre', typeString: 'Position', color: '#2dd4ee' }, { id: 2, name: 'Circle', typeString: 'EFX' }, { id: 3, name: 'Front', typeString: 'FixtureGroup' }] }),
    base(21, 3, 'XYPad', 1550, 330, 350, 260, { caption: 'Floor aim', position: { x: 128, y: 128 }, horizontalRange: { min: 0, max: 255 }, verticalRange: { min: 0, max: 255 }, activePresetId: -1, presetsList: [],
      floorControl: true, floorPosition: { x: 5, y: 0, z: 3 }, floorSize: { x: 11, y: 4, z: 6 }, floorHeightMax: 20, floorHeightStep: 0.5 }),
    base(30, 9, 'AudioTriggers', 560, 425, 300, 150, { caption: 'Sound reactive', enabled: true, volume: 70, bars: 10 }),
    base(31, 10, 'Animation', 880, 425, 300, 150, { caption: 'Rainbow', visibilityMask: 255, faderLevel: 180, algorithms: ['Plain colour', 'Stripes', 'Plasma'], algorithmIndex: 1, color1: '#ff0044', color2: '#00ccff', color3: '#44ff00', color4: '#ffffff', color5: '#000000' }),
    base(40, 6, 'Speed', 1000, 24, 360, 380, { caption: 'Chase speed', visibilityMask: 0x7fe, currentTime: 1500, currentFactor: 6, timeMin: 0, timeMax: 10000, presetsList: [{ name: '250 ms', value: 250 }, { name: '1 s', value: 1000 }, { name: '1.5 s', value: 1500 }] }),
    base(50, 11, 'Clock', 1390, 24, 220, 90, { caption: 'Clock', clockType: 0, currentTime: 12 * 3600 + 34 * 60 + 56, scheduledDaysMask: 0b0011111 }),
    base(51, 11, 'Clock', 1390, 130, 220, 90, { caption: 'Stopwatch', clockType: 1, currentTime: 0, running: false }),
    base(52, 11, 'Clock', 1390, 236, 220, 90, { caption: 'Countdown', clockType: 2, currentTime: 90000, targetTime: 90000, running: false }),
    base(60, 7, 'CueList', 560, 600, 620, 260, { caption: 'Show', playbackStatus: 0, playbackIndex: -1, nextStepIndex: -1, sideFaderMode: 1, sideFaderLevel: 25, primaryTop: true, playbackLayout: 0,
      steps: [
        { funcType: 'Scene', funcName: 'Opening look', funcID: 1, fadeIn: 2000, hold: 8000, fadeOut: 1000, duration: 11000, note: 'House to half' },
        { funcType: 'Chaser', funcName: 'Verse chase', funcID: 2, fadeIn: 0, hold: 500, fadeOut: 0, duration: 500, note: '' },
        { funcType: 'EFX', funcName: 'Movers circle', funcID: 3, fadeIn: 1500, hold: -2, fadeOut: 1500, duration: -2, note: 'Chorus' },
        { funcType: 'RGBMatrix', funcName: 'Wall wash', funcID: 4, fadeIn: 90000, hold: 0, fadeOut: 250, duration: 90250, note: '' }] }),
    base(80, 5, 'SoloFrame', 1550, 610, 340, 250, { caption: 'Looks (solo frame)', showHeader: true, showEnable: true, multiPageMode: false, totalPages: 1, currentPage: 0, children: [
      base(81, 1, 'Button', 14, 50, 96, 80, { caption: 'Look A', actionType: 0, state: 0 }),
      base(82, 1, 'Button', 118, 50, 96, 80, { caption: 'Look B', actionType: 0, state: 0, bgColor: '#2f9e55' }),
      base(83, 1, 'Button', 222, 50, 96, 80, { caption: 'Look C', actionType: 0, state: 0 }),
      base(84, 2, 'Slider', 14, 140, 90, 92, { caption: 'Fill', value: 80, rangeLow: 0, rangeHigh: 255, widgetStyle: 'Slider', clickAndGoType: 'None' })] }),
    base(70, 4, 'Frame', 1200, 600, 330, 260, { caption: 'Multi-page frame', showHeader: true, showEnable: true, multiPageMode: true, totalPages: 2, currentPage: 0, pageLabels: ['Colours', 'Effects'], pagesLoop: true, isCollapsed: false, children: [
      base(71, 1, 'Button', 14, 50, 140, 90, { caption: 'Red', page: 0, actionType: 0, state: 0, bgColor: '#d83a3a' }),
      base(72, 1, 'Button', 170, 50, 140, 90, { caption: 'Green', page: 0, actionType: 0, state: 0, bgColor: '#2f9e55' }),
      base(73, 1, 'Button', 14, 50, 140, 90, { caption: 'Pulse', page: 1, actionType: 0, state: 0 }),
      base(74, 1, 'Button', 170, 50, 140, 90, { caption: 'Sweep', page: 1, actionType: 0, state: 0 })] }),
  ];
  const page = (caption, children) => ({ ...base(-1, 4, 'Frame', 0, 0, 1920, 1080, { caption, children, showHeader: false }), index: 0, totalPages: 1, bgColor: '#333333' });
  return { app: { name: 'Q Light Controller Plus (mock)', version: '5.3.0' }, selectedPage: 0, zeroOnMute: false, version: 1, pixelDensity: 5.5,
    pages: [page('Main', kids), page('Empty page', [])] };
}
let vc = demoVC();
const flatten = (ws) => ws.flatMap((w) => [w, ...flatten(w.children || [])]);
for (const w of flatten(vc.pages)) state[w.id] = w;

/* Output mute / solo (DESIGN.md). silenced(W) = muted_eff(W) or (anySolo and not lives_by_solo(W)). */
const parentOf = new Map();
(function link(ws, parent) { for (const w of ws) { if (parent !== undefined) parentOf.set(w.id, parent); link(w.children || [], w.id); } })(vc.pages.flatMap((p) => p.children || []));
const widgetsList = () => Object.values(state).filter((w) => w.id >= 0);
function recomputeSilenced() {
  const all = widgetsList();
  const kids = new Map();
  for (const [id, p] of parentOf) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(id); }
  const soloBelow = (id) => (kids.get(id) || []).some((c) => state[c].solo || soloBelow(c));
  const anySolo = all.some((w) => w.solo);
  const changed = [];
  for (const w of all) {
    const chain = []; for (let c = w.id; c !== undefined; c = parentOf.get(c)) chain.push(state[c]);
    const silenced = chain.some((x) => x.muted) || (anySolo && !(chain.some((x) => x.solo) || soloBelow(w.id)));
    if (silenced !== w.silenced) { w.silenced = silenced; changed.push(w); }
  }
  return changed;
}
const announce = (...ws) => { for (const w of ws) broadcast(`${w.id}|WIDGET_STATE|${+w.muted}|${+w.solo}|${+w.silenced}`); };
if (STOCK) for (const w of widgetsList()) { delete w.muted; delete w.solo; delete w.silenced; } // unpatched QLC+: no mute/solo keys at all

const options = (items, sel) => items.map(([v, l]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${l}</option>`).join('\n');
const IN = [['None|-1', '[None] None'], ['ArtNet|0', '[ArtNet] 10.0.100.5'], ['ArtNet|1', '[ArtNet] 127.0.0.1'], ['E1.31|0', '[E1.31] 10.0.100.5'], ['Loopback|0', '[Loopback] Loopback 1'], ['OSC|0', '[OSC] 10.0.100.5']];
const OUT = [...IN.slice(0, 5), ['MIDI|0', '[MIDI] Synth'], IN[5]];
const PROFILES = ['None', 'Akai APC40', 'Behringer BCF2000', 'Generic MIDI', 'Novation Launchpad'];
function configHTML() {
  const rows = [0, 1, 2, 3].map((u) => `<tr style="text-align: center;"><td>Universe ${u + 1}</td>
<td><select onchange="ioChanged('INPUT', ${u}, this.value);">\n${options(IN, u === 1 ? 'ArtNet|1' : 'None|-1')}</select></td>
<td><select onchange="ioChanged('OUTPUT', ${u}, this.value);">\n${options(OUT, u === 0 ? 'E1.31|0' : 'None|-1')}</select></td>
<td><select onchange="ioChanged('FB', ${u}, this.value);">\n${options(IN.slice(0, 2), 'None|-1')}</select></td>
<td><select onchange="ioChanged('PROFILE', ${u}, this.value);">\n${options(PROFILES.map((p) => [p, p]), 'None')}</select></td>
<td><label><input type="checkbox" ${u === 2 ? 'checked' : ''} onchange="ioChanged('PASSTHROUGH', ${u}, this.checked);">Passthrough</label></td></tr>`).join('\n');
  return `<!DOCTYPE html><html><body><table class="hovertable"><tr><th>Universe</th><th>Input</th><th>Output</th><th>Feedback</th><th>Profile</th></tr>${rows}</table>
<table class="hovertable"><tr><th>Input</th><th>Output</th></tr><tr><td><select onchange="ioChanged('AUDIOIN', this.value);"><option value="__qlcplusdefault__">Default device</option><option value="Mic" selected>Microphone</option></select></td>
<td><select onchange="ioChanged('AUDIOOUT', this.value);"><option value="__qlcplusdefault__" selected>Default device</option><option value="Spk">Speakers</option></select></td></tr></table>
<table class="hovertable"><tr><th>File name</th></tr><tr><td>My-Fixture.qxf</td></tr></table></body></html>`;
}
const simpleDeskHTML = () => `<select id="universeSelect">${[1, 2, 3, 4].map((n) => `<option value="${n - 1}">Mock universe ${n}</option>`).join('')}</select>`;

/* ------------------------------------------------------------ http */
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (url === '/vc.json') return send(200, 'application/json', JSON.stringify(vc));
  if (url === '/config') return send(200, 'text/html', configHTML());
  if (url === '/simpleDesk') return send(200, 'text/html', simpleDeskHTML());
  if (url === '/loadProject' || url === '/loadFixture') {
    let n = 0; req.on('data', (c) => { n += c.length; }); req.on('end', () => { console.log(`[http] ${url} received ${n} bytes`); send(200, 'text/html', 'ok'); });
    return;
  }
  send(404, 'text/plain', 'not found');
});

/* ------------------------------------------------------------ websocket (minimal RFC 6455) */
const sockets = new Set();
function frame(text) {
  const p = Buffer.from(text);
  const head = p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]);
  return Buffer.concat([head, p]);
}
const reply = (s, text) => s.write(frame(text));
const broadcast = (text, except) => { for (const s of sockets) if (s !== except) reply(s, text); };

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sockets.add(socket);
  let buf = Buffer.alloc(0);
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 15;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 128;
      if (buf.length < off + (masked ? 4 : 0) + len) return;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      const start = off + (masked ? 4 : 0);
      const payload = Buffer.from(buf.subarray(start, start + len));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      buf = buf.subarray(start + len);
      if (op === 8) { socket.end(); return; }
      if (op === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue; }
      if (op === 1) onMessage(socket, payload.toString());
    }
  });
  socket.on('close', () => sockets.delete(socket));
  socket.on('error', () => sockets.delete(socket));
});

function onMessage(s, msg) {
  const p = msg.split('|');
  console.log('[ws] <-', msg.length > 120 ? msg.slice(0, 120) + '…' : msg);
  if (p[0] === 'CH') { dmx[parseInt(p[1], 10) - 1] = parseInt(p[2], 10); override[parseInt(p[1], 10) - 1] = 1; return; }
  if (p[0] === 'QLC+IO') return;
  if (p[0] === 'VC_MUTE_ALL' && !STOCK) {
    const on = p[1] === '1';
    const touched = [];
    for (const w of widgetsList()) { if (w.muted !== on || (!on && w.solo)) { w.muted = on; if (!on) w.solo = false; touched.push(w); } }
    const changed = recomputeSilenced();
    return announce(...new Set([...touched, ...changed]));
  }
  if (p[0] === 'VC_ZERO_ON_MUTE' && !STOCK) { vc.zeroOnMute = p[1] === '1'; return broadcast(msg, null); }
  if (p[0] === 'VC_PAGE') { vc.selectedPage = parseInt(p[1], 10); return broadcast(msg, s); }
  if (p[0] === 'QLC+API') {
    switch (p[1]) {
      case 'isProjectLoaded': return reply(s, 'QLC+API|isProjectLoaded|true');
      case 'getChannelsValues': {
        const uni = parseInt(p[2], 10), addr = parseInt(p[3], 10), n = parseInt(p[4], 10);
        let out = 'QLC+API|getChannelsValues';
        for (let i = 0; i < n; i++) {
          const ch = addr + i, idx = (uni - 1) * 512 + ch - 1;
          const type = ch % 8 === 1 ? '0' : ch % 8 === 2 ? '4' : ch % 8 === 3 ? '1.#ff4400' : ch % 8 === 4 ? '2' : '';
          out += `|${ch}|${dmx[idx]}|${type}|${override[idx]}`;
        }
        return reply(s, out);
      }
      case 'sdResetChannel': { const i = parseInt(p[2], 10) - 1; dmx[i] = 0; override[i] = 0; return; }
      case 'sdResetUniverse': { const u = parseInt(p[2], 10) - 1; dmx.fill(0, u * 512, u * 512 + 512); override.fill(0, u * 512, u * 512 + 512); return; }
      // output safety (patched QLC+; a stock one answers these with an empty payload)
      case 'getBlackout': return reply(s, `QLC+API|getBlackout|${STOCK ? '' : +blackout}`);
      case 'setBlackout': { if (STOCK) return reply(s, 'QLC+API|setBlackout|'); blackout = p[2] === '1'; reply(s, `QLC+API|setBlackout|${+blackout}`); return broadcast(`QLC+API|getBlackout|${+blackout}`, s); }
      case 'stopAllFunctions': if (STOCK) return reply(s, 'QLC+API|stopAllFunctions|'); fnRunning.clear(); return reply(s, 'QLC+API|stopAllFunctions|ok');
      case 'getFunctionsList': return reply(s, 'QLC+API|getFunctionsList|1|Opening look|2|Verse chase|3|Movers circle|4|Wall wash|5|Ambient|6|Strobe burst');
      case 'getFunctionType': return reply(s, `QLC+API|getFunctionType|${['Scene', 'Chaser', 'EFX', 'RGBMatrix', 'Scene', 'Chaser'][parseInt(p[2], 10) - 1] || 'Scene'}`);
      case 'getFunctionStatus': return reply(s, `QLC+API|getFunctionStatus|${fnRunning.has(p[2]) ? 'Running' : 'Stopped'}`);
      case 'setFunctionStatus': if (p[3] === '1') fnRunning.add(p[2]); else fnRunning.delete(p[2]); return;
      default: {
        const info = STOCK ? null : infoApi(p[1], p);
        // like the real server: unknown calls are answered with an empty payload
        return reply(s, `QLC+API|${p[1]}|${info ?? ''}`);
      }
    }
  }
  /* widget messages: "<id>|<value>" or "<id>|<CMD>|args" */
  const id = parseInt(p[0], 10);
  const w = state[id];
  if (!w) return;
  if (p.length === 2) {
    const v = parseInt(p[1], 10);
    if (w.typeId === 1) { w.state = v; broadcast(`${id}|BUTTON|${v}`); }
    else if (w.typeId === 2) { w.value = v; broadcast(`${id}|SLIDER|${v}|${v}`); }
    else if (w.typeId === 9) { w.enabled = v > 0; broadcast(`${id}|AUDIOTRIGGERS|${v > 0 ? 1 : 0}`); }
    return;
  }
  switch (p[1]) {
    case 'PLAY': w.playbackStatus = w.playbackStatus === 1 ? 0 : 1; if (w.playbackIndex < 0) w.playbackIndex = 0; return broadcast(`${id}|CUE_STATE|${w.playbackStatus}|${w.playbackIndex}|${(w.playbackIndex + 1) % w.steps.length}|${w.sideFaderLevel}|1`);
    case 'STOP': w.playbackStatus = 0; w.playbackIndex = -1; return broadcast(`${id}|CUE_STATE|0|-1|-1|${w.sideFaderLevel}|1`);
    case 'NEXT': case 'PREV': { const d = p[1] === 'NEXT' ? 1 : -1; w.playbackIndex = (w.playbackIndex + d + w.steps.length) % w.steps.length; return broadcast(`${id}|CUE_STATE|${w.playbackStatus}|${w.playbackIndex}|${(w.playbackIndex + 1) % w.steps.length}|${w.sideFaderLevel}|1`); }
    case 'STEP': w.playbackIndex = parseInt(p[2], 10); return broadcast(`${id}|CUE_STATE|1|${w.playbackIndex}|${(w.playbackIndex + 1) % w.steps.length}|${w.sideFaderLevel}|1`);
    case 'SPEED_TIME': return broadcast(`${id}|SPEED_STATE|${p[2]}|${w.currentFactor}`);
    case 'SPEED_FACTOR': w.currentFactor = parseInt(p[2], 10); return broadcast(`${id}|SPEED_STATE|${w.currentTime}|${w.currentFactor}`);
    case 'XYPAD_FLOOR': { // x y z in metres, clamped like QLC+ does
      if (!w.floorControl) return;
      const c = (v, lo, hi) => Math.min(hi, Math.max(lo, parseFloat(v) || 0));
      w.floorPosition = { x: c(p[2], 0, w.floorSize.x), y: c(p[3], 0, w.floorHeightMax), z: c(p[4], 0, w.floorSize.z) };
      return broadcast(`${id}|XYPAD_FLOOR|1|${w.floorPosition.x}|${w.floorPosition.y}|${w.floorPosition.z}|${w.floorSize.x}|${w.floorSize.z}`);
    }
    case 'WIDGET_MUTE': case 'WIDGET_SOLO': {
      if (STOCK) return;
      w[p[1] === 'WIDGET_MUTE' ? 'muted' : 'solo'] = p[2] === '1';
      return announce(...new Set([w, ...recomputeSilenced()]));
    }
    case 'CLOCK_PLAY': case 'CLOCK_RESET': return;
    default: return;
  }
}
const fnRunning = new Set();
let blackout = false;

server.listen(PORT, () => console.log(`Mock QLC+ listening on http://localhost:${PORT}  (try: node server.js --qlc http://localhost:${PORT})`));
