// Development server with live reload. Not used in production.
//
// Serves the repository root as static files and reloads open browser tabs whenever a
// file changes. It has no dependencies: run it with `npm run dev`, or in Docker with
// `docker compose -f docker-compose.dev.yml up`.

import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const POLL_MS = 300;
const RELOAD_PATH = '/__livereload';
const CLIENT_PATH = '/__livereload.js';
const MAX_CLIENTS = 50;
// Only loopback host names may address the server, which blocks DNS rebinding. Add more
// (e.g. a LAN IP for testing on a phone) with ALLOWED_HOSTS=name1,name2.
const ALLOWED_HOSTS = new Set([
  'localhost', '127.0.0.1', '[::1]',
  ...(process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
]);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// Served as an external script, so the page's Content-Security-Policy (script-src 'self')
// allows it.
const CLIENT_JS = `new EventSource('${RELOAD_PATH}').addEventListener('reload', () => location.reload());\n`;
const CLIENT = `<script src="${CLIENT_PATH}"></script>`;

const clients = new Set();

const server = createServer(async (req, res) => {
  const host = (req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    res.writeHead(421).end('Misdirected request');
    return;
  }

  // A malformed URL (e.g. "/%") must not throw outside a try: in an async handler that
  // becomes an unhandled rejection, which stops the whole process.
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  if (pathname === CLIENT_PATH) {
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
    res.end(CLIENT_JS);
    return;
  }

  if (pathname === RELOAD_PATH) {
    if (clients.size >= MAX_CLIENTS) {
      res.writeHead(503).end('Too many live-reload connections');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  let file = resolve(ROOT, '.' + pathname);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (file.split(sep).some((part) => part.startsWith('.') && part.length > 1)) {
    res.writeHead(404).end('Not found');
    return;
  }

  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    let body = await readFile(file);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    if (extname(file) === '.html') {
      body = body.toString().replace('</body>', `${CLIENT}\n</body>`);
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

// Polling instead of fs.watch: file events do not always cross a Docker bind mount.
const IGNORED = new Set(['.git', 'node_modules', 'test', 'scripts']);
let snapshot = '';

async function scan(dir = ROOT) {
  const entries = await readdir(dir, { withFileTypes: true });
  const parts = await Promise.all(
    entries
      .filter((e) => !e.name.startsWith('.') && !IGNORED.has(e.name))
      .map(async (e) => {
        const path = join(dir, e.name);
        if (e.isDirectory()) return scan(path);
        const { mtimeMs, size } = await stat(path);
        return `${path}:${mtimeMs}:${size}`;
      }),
  );
  return parts.sort().join('\n');
}

async function poll() {
  try {
    const next = await scan();
    if (snapshot && next !== snapshot) {
      console.log(`Change detected, reloading ${clients.size} tab(s)`);
      for (const res of clients) res.write('event: reload\ndata: \n\n');
    }
    snapshot = next;
  } catch (err) {
    console.error(err.message);
  }
  setTimeout(poll, POLL_MS);
}

server.listen(PORT, HOST, () => {
  console.log(`Dev server with live reload on http://localhost:${PORT}`);
  poll();
});
