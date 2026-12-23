'use strict';

/**
 * Local preview that behaves like Vercel for this site: static files, the redirects and rewrites in
 * vercel.json, and the api/*.js functions. No npm install needed.
 *
 *   node scripts/dev-server.js            -> http://localhost:5173
 *
 * Without Supabase settings, stories are kept in .dev-data/ (a JSON file and a photos folder) and
 * emails are saved to .dev-data/outbox/ instead of being sent. Real settings can go in .env.local.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 5173);

// .env.local (KEY=value lines), never committed
const envFile = path.join(ROOT, '.env.local');
if (fs.existsSync(envFile)) {
  fs.readFileSync(envFile, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  });
}
if (!process.env.SUPABASE_URL) process.env.STORIES_DEV_DIR = process.env.STORIES_DEV_DIR || path.join(ROOT, '.dev-data');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain', '.xml': 'application/xml', '.ico': 'image/x-icon',
};

// "/stories/:slug" -> RegExp with named groups
function matcher(source) {
  const re = '^' + source.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:([a-zA-Z]+)/g, '(?<$1>[^/]+)') + '$';
  return new RegExp(re);
}
function fill(dest, groups) { return dest.replace(/:([a-zA-Z]+)/g, (m, k) => encodeURIComponent(groups[k] || '')); }

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString('utf8');
  const type = req.headers['content-type'] || '';
  if (!text) return undefined;
  if (type.includes('application/json')) return JSON.parse(text);
  if (type.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(text));
  return text;
}

const server = http.createServer(async (req, res) => {
  try {
    let url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);

    for (const r of config.redirects || []) {
      const m = matcher(r.source).exec(pathname);
      if (m) { res.writeHead(r.permanent ? 308 : 307, { Location: fill(r.destination, m.groups || {}) }); return res.end(); }
    }
    for (const r of config.rewrites || []) {
      const m = matcher(r.source).exec(pathname);
      if (m) {
        const dest = new URL(fill(r.destination, m.groups || {}), 'http://localhost');
        url.searchParams.forEach((v, k) => { if (!dest.searchParams.has(k)) dest.searchParams.set(k, v); });
        url = dest; pathname = dest.pathname;
        break;
      }
    }

    if (pathname.startsWith('/api/')) {
      const name = pathname.slice(5).replace(/\.js$/, '');
      const file = path.join(ROOT, 'api', name + '.js');
      if (name.startsWith('_') || !/^[a-z0-9-]+$/.test(name) || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
      Object.keys(require.cache).forEach((k) => { if (k.startsWith(path.join(ROOT, 'api'))) delete require.cache[k]; });
      req.query = Object.fromEntries(url.searchParams);
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') req.body = await readBody(req);
      return await require(file)(req, res);
    }

    let filePath;
    if (pathname.startsWith('/dev-uploads/') && process.env.STORIES_DEV_DIR) {
      filePath = path.join(process.env.STORIES_DEV_DIR, path.normalize(pathname.slice('/dev-uploads/'.length)).replace(/^(\.\.[/\\])+/, ''));
    } else {
      filePath = path.join(ROOT, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''));
      if (pathname.endsWith('/')) filePath = path.join(filePath, 'index.html');
    }
    if (!filePath.startsWith(ROOT) && !(process.env.STORIES_DEV_DIR && filePath.startsWith(process.env.STORIES_DEV_DIR))) { res.writeHead(403); return res.end(); }
    if (/[\\/](\.git|\.env|\.dev-data[\\/]stories\.json)/.test(filePath)) { res.writeHead(404); return res.end(); }
    fs.stat(filePath, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('Restora preview on http://localhost:' + PORT + (process.env.STORIES_DEV_DIR ? ' (local story store: ' + process.env.STORIES_DEV_DIR + ')' : ' (Supabase)'));
});
