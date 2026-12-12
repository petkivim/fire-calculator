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

const CLIENT = `<script>
new EventSource('${RELOAD_PATH}').addEventListener('reload', () => location.reload());
</script>`;

const clients = new Set();

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');

  if (pathname === RELOAD_PATH) {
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

  let file = resolve(ROOT, '.' + decodeURIComponent(pathname));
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
