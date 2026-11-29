#!/usr/bin/env node
/*
  QLC+ Modern UI - tiny zero-dependency server

  Serves the static UI from ./public and transparently forwards everything
  else (vc.json, /qlcplusWS websocket, /config, /loadProject, /qrc/*, ...)
  to a running QLC+ web server.

    node server.js                              -> http://localhost:8080  ->  QLC+ at http://localhost:9999
    node server.js --qlc http://192.168.1.20:9999 --port 3000
    node server.js --host 127.0.0.1             -> only reachable from this machine
    node server.js --project C:\shows\gig.qxw   -> fixture patch for the keypad's OF command, re-read on save

  Environment variables: QLC_URL, PORT, HOST
*/
'use strict';

const http = require('http');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') out.help = true;
    else if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      out[k] = v !== undefined ? v : argv[++i];
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(`Usage: node server.js [--qlc <url>] [--port <n>] [--host <addr>]

  --qlc   URL of the QLC+ web server   (default http://localhost:9999, env QLC_URL)
  --port  port to listen on            (default 8080, env PORT)
  --host  address to bind              (default 0.0.0.0, env HOST)
  --project  path of the QLC+ workspace (.qxw) to read the fixture patch from (env QLC_PROJECT)`);
  process.exit(0);
}

const qlcRaw = args.qlc || process.env.QLC_URL || 'http://localhost:9999';
let upstream;
try {
  upstream = new URL(/^https?:\/\//.test(qlcRaw) ? qlcRaw : `http://${qlcRaw}`);
} catch {
  console.error(`Invalid --qlc value: ${qlcRaw}`);
  process.exit(1);
}
if (upstream.protocol !== 'http:') {
  console.error('Only http:// QLC+ servers are supported.');
  process.exit(1);
}
const upHost = upstream.hostname;
const upPort = Number(upstream.port) || 80;
const PORT = Number(args.port || process.env.PORT || 8080);
const HOST = args.host || process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return false;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.normalize(path.join(ROOT, pathname));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return false;
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).pipe(res);
  return true;
}

function probeUpstream(cb) {
  const req = http.request(
    { host: upHost, port: upPort, path: '/', method: 'GET', timeout: 1500 },
    (r) => {
      r.destroy();
      cb(true);
    }
  );
  req.on('timeout', () => req.destroy());
  req.on('error', () => cb(false));
  req.end();
}

/* ---------- fixture patch ----------
   QLC+'s web API cannot list fixtures, but the workspace (.qxw) file can. We learn the patch from:
     1. --project <file.qxw>   (re-read whenever the file changes)
     2. a project loaded through this UI (the /loadProject upload passes through us)
     3. POST /__fixtures       (the keypad's "Load .qxw" button)
   and remember the last result in .fixtures-cache.json next to this file. */
const CACHE = path.join(__dirname, '.fixtures-cache.json');
let patch = { source: null, updated: null, fixtures: [] };
let parseFixtures = () => [];
const parserReady = import(pathToFileURL(path.join(ROOT, 'assets', 'js', 'qxw.js')).href).then((m) => {
  parseFixtures = m.parseFixtures;
});

function setPatch(source, text) {
  const fixtures = parseFixtures(text);
  patch = { source, updated: new Date().toISOString(), fixtures };
  try { fs.writeFileSync(CACHE, JSON.stringify(patch)); } catch { /* read-only install dir: keep in memory */ }
  console.log(`  fixtures: ${fixtures.length} from ${source}`);
  return patch;
}

function watchProject(file) {
  const load = () => {
    try { setPatch(`file ${path.basename(file)}`, fs.readFileSync(file, 'utf8')); }
    catch (e) { console.warn(`  ! cannot read ${file}: ${e.message}`); }
  };
  load();
  let t;
  try {
    fs.watch(file, () => { clearTimeout(t); t = setTimeout(load, 300); });
  } catch (e) { console.warn(`  ! cannot watch ${file}: ${e.message}`); }
}

function readBody(req, limit, cb) {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => { if (size < limit) { chunks.push(c); size += c.length; } });
  req.on('end', () => cb(Buffer.concat(chunks).toString('utf8')));
}

function handleFixtures(req, res) {
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  if (req.method === 'GET') return json(200, patch);
  if (req.method === 'POST') {
    return readBody(req, 64 * 1024 * 1024, async (text) => {
      await parserReady;
      json(200, setPatch('uploaded workspace', text));
    });
  }
  json(405, { error: 'method not allowed' });
}

function proxy(req, res) {
  const headers = { ...req.headers, host: `${upHost}:${upPort}` };
  const up = http.request(
    { host: upHost, port: upPort, path: req.url, method: req.method, headers },
    (ur) => {
      res.writeHead(ur.statusCode, ur.headers);
      ur.pipe(res);
    }
  );
  up.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Cannot reach QLC+ at ${upstream.origin}. Is the QLC+ web server running?`);
  });
  res.on('close', () => up.destroy());
  req.pipe(up);
  // Project uploads: learn the fixture patch from the .qxw while it streams through.
  if (req.method === 'POST' && req.url.split('?')[0] === '/loadProject') {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { if (size < 64 * 1024 * 1024) { chunks.push(c); size += c.length; } });
    req.on('end', async () => {
      await parserReady;
      setPatch('project loaded via this UI', Buffer.concat(chunks).toString('utf8'));
    });
  }
}

const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/__fixtures') return handleFixtures(req, res);
  if (req.url === '/__status') {
    return probeUpstream((ok) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ upstream: upstream.origin, reachable: ok }));
    });
  }
  if (serveStatic(req, res)) return;
  proxy(req, res);
});

// Websocket tunnel: replay the upgrade request upstream, then pipe raw bytes.
server.on('upgrade', (req, socket, head) => {
  const up = net.connect(upPort, upHost);
  const bail = () => {
    socket.destroy();
    up.destroy();
  };
  up.on('error', bail);
  socket.on('error', bail);
  up.on('connect', () => {
    let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i];
      let v = req.rawHeaders[i + 1];
      const lk = k.toLowerCase();
      if (lk === 'host') v = `${upHost}:${upPort}`;
      else if (lk === 'origin') v = upstream.origin;
      raw += `${k}: ${v}\r\n`;
    }
    up.write(raw + '\r\n');
    if (head && head.length) up.write(head);
    up.pipe(socket);
    socket.pipe(up);
  });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Try --port <other>.`);
  else console.error(e);
  process.exit(1);
});

try { patch = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { /* no cache yet */ }
const projectFile = args.project || process.env.QLC_PROJECT;
if (projectFile) parserReady.then(() => watchProject(path.resolve(projectFile)));

server.listen(PORT, HOST, () => {
  console.log('\n  QLC+ Modern UI');
  console.log(`  forwarding to QLC+ at ${upstream.origin}\n`);
  console.log(`  Local:    http://localhost:${PORT}`);
  if (HOST === '0.0.0.0' || HOST === '::') {
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const a of addrs || []) {
        if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
          console.log(`  Network:  http://${a.address}:${PORT}`);
      }
    }
  }
  console.log('\n  Press Ctrl+C to stop.\n');
  probeUpstream((ok) => {
    if (!ok) console.warn(`  ! QLC+ is not reachable at ${upstream.origin} (start its web server; the UI will reconnect automatically)\n`);
  });
});
