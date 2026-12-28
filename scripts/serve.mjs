/**
 * Opportunity OS — Zero-Dependency Dual-Origin CORS Server
 *
 * Serves BOTH independent Open Agentic Web sites on distinct local origins:
 *   - Opportunity OS:       http://localhost:4173
 *   - Opportunity Exchange: http://localhost:4174
 *
 * Sets proper CORS headers and MIME types so real cross-origin browser
 * fetch() and dynamic ES module import() work identically to production HTTPS hosting.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

function startSite({ name, dir, port }) {
  const absDir = path.resolve(dir);

  const server = http.createServer((req, res) => {
    // Always set CORS headers for Open Agentic Web interoperability
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://localhost:${port}`);
    let safeRel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (!safeRel || safeRel.endsWith('/')) safeRel += 'index.html';

    const targetPath = path.resolve(absDir, safeRel);
    if (!targetPath.startsWith(absDir + path.sep) && targetPath !== absDir) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.stat(targetPath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Not Found: ${reqUrl.pathname}`);
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });

      const originTag = req.headers.origin ? ` [CORS from ${req.headers.origin}]` : '';
      console.log(`[${name}:${port}] ${req.method} ${reqUrl.pathname}${originTag}`);

      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(targetPath).pipe(res);
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`✓ ${name} serving at http://localhost:${port} (${absDir})`);
  });

  return server;
}

const osPort = Number(process.env.OS_PORT) || 4173;
const exPort = Number(process.env.EX_PORT) || 4174;

startSite({ name: 'Opportunity OS', dir: path.join(rootDir, 'opportunity-os'), port: osPort });
startSite({ name: 'Opportunity Exchange', dir: path.join(rootDir, 'opportunity-exchange'), port: exPort });

console.log('\nOpen Agentic Web Dual-Origin Dev Server ready.');
console.log('Keep this terminal open while testing cross-origin peer agent delegation.\n');
