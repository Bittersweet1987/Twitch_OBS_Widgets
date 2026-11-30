// HTTP-Server: liefert Overlay und Einstellungsseite aus, stellt die REST-API bereit und
// nimmt WebSocket-Verbindungen an. Lauscht ausschließlich auf 127.0.0.1.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { acceptUpgrade } from './ws.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const ALLOWED_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('Body zu groß')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Ungültiges JSON')); }
    });
    req.on('error', reject);
  });
}

/**
 * @param {object} o
 * @param {string} o.publicDir
 * @param {Record<string, (body:any, req:any) => any>} o.routes  "METHOD /pfad" -> Handler
 * @param {import('./ws.js').Hub} o.hub
 */
export function createHttpServer({ publicDir, routes, hub, log, extraStatic = {}, version = '' }) {
  const root = path.resolve(publicDir);

  const server = http.createServer(async (req, res) => {
    // Schutz gegen DNS-Rebinding: nur lokale Host-Header akzeptieren.
    if (!ALLOWED_HOSTS.test(req.headers.host || '')) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);

    if (pathname.startsWith('/api/')) {
      // Schreibende Anfragen benötigen einen eigenen Header -> fremde Webseiten können sie nicht auslösen (CSRF).
      if (req.method !== 'GET' && req.headers['x-raidtrain'] !== '1') {
        sendJson(res, 403, { error: 'Fehlender Header' });
        return;
      }
      const handler = routes[`${req.method} ${pathname}`];
      if (!handler) { sendJson(res, 404, { error: 'Nicht gefunden' }); return; }
      try {
        const body = req.method === 'GET' ? Object.fromEntries(url.searchParams) : await readBody(req);
        const result = await handler(body, req);
        sendJson(res, 200, result ?? { ok: true });
      } catch (e) {
        log?.warn(`API ${pathname}: ${e.message}`);
        sendJson(res, e.status || 400, { error: e.message });
      }
      return;
    }

    // Zusätzliche Verzeichnisse (z. B. erzeugte Durchsagen unter /tts/)
    for (const [prefix, dir] of Object.entries(extraStatic)) {
      if (!pathname.startsWith(prefix)) continue;
      const name = pathname.slice(prefix.length);
      if (!/^[a-f0-9]{16}\.wav$/.test(name)) { res.writeHead(404).end(); return; }
      const f = path.join(dir, name);
      fs.stat(f, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'max-age=86400', 'Content-Length': st.size });
        fs.createReadStream(f).pipe(res);
      });
      return;
    }

    if (pathname === '/' || pathname === '/admin') {
      res.writeHead(302, { Location: '/admin/' }).end();
      return;
    }
    if (pathname === '/overlay') pathname = '/overlay.html';
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.resolve(root, `.${pathname}`);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nicht gefunden'); return; }
      const ext = path.extname(file).toLowerCase();
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        // Nie zwischenspeichern: OBS (CEF) hält sonst nach einem Update alten Code fest
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      };
      if (ext === '.html') {
        // Seiten kennen die Version, mit der sie ausgeliefert wurden (Vergleich mit dem Server)
        fs.readFile(file, 'utf8', (e2, html) => {
          if (e2) { res.writeHead(500).end(); return; }
          res.writeHead(200, headers).end(html.replaceAll('__RT_VERSION__', version));
        });
        return;
      }
      res.writeHead(200, headers);
      fs.createReadStream(file).pipe(res);
    });
  });

  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws' || !ALLOWED_HOSTS.test(req.headers.host || '')) {
      socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
      return;
    }
    // Browser senden einen Origin-Header: nur Seiten dieses Servers (oder OBS ohne/mit file-Origin) zulassen.
    const origin = req.headers.origin;
    if (origin && origin !== 'null') {
      try {
        if (!ALLOWED_HOSTS.test(new URL(origin).host)) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
      } catch { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    }
    const role = ['overlay', 'preview', 'admin'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : 'overlay';
    const conn = acceptUpgrade(req, socket, { role });
    if (conn) hub.add(conn);
  });

  return server;
}
