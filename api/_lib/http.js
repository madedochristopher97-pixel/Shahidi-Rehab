'use strict';

// Small helpers shared by the api/ functions. Files in api/_lib are not routes (leading underscore).

const crypto = require('crypto');

const MAX_BODY = 200 * 1024; // a full story is about 10,000 characters

function send(res, status, body, headers) {
  res.statusCode = status;
  Object.keys(headers || {}).forEach((k) => res.setHeader(k, headers[k]));
  res.end(body);
}

function json(res, status, data, cache) {
  send(res, status, JSON.stringify(data), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cache || 'no-store',
  });
}

function html(res, status, markup, cache) {
  send(res, status, markup, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': cache || 'no-store',
    'X-Robots-Tag': 'noindex',
  });
}

function methodNotAllowed(res, allowed) {
  send(res, 405, '', { Allow: allowed.join(', ') });
}

// Vercel parses JSON and urlencoded bodies into req.body; the local dev server does the same.
// When nothing parsed it (other hosts), read the stream ourselves.
async function readBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'string') return parseRaw(req.body, req.headers['content-type']);
    if (Buffer.isBuffer(req.body)) return parseRaw(req.body.toString('utf8'), req.headers['content-type']);
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Body too large'), { status: 413 });
    chunks.push(chunk);
  }
  return parseRaw(Buffer.concat(chunks).toString('utf8'), req.headers['content-type']);
}

function parseRaw(text, type) {
  if (!text) return {};
  if (/application\/x-www-form-urlencoded/.test(type || '')) return Object.fromEntries(new URLSearchParams(text));
  try { return JSON.parse(text); } catch (e) { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

function query(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  return Object.fromEntries(new URL(req.url, 'http://local').searchParams);
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function siteOrigin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'www.restorarehabcenter.com';
  const proto = req.headers['x-forwarded-proto'] || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https');
  return proto + '://' + host;
}

// Secret for signed links and hashed voters. A dedicated STORIES_SECRET is best; the Supabase
// secret key works too, so setup needs one variable fewer.
function secret() {
  const s = process.env.STORIES_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (process.env.STORIES_DEV_DIR ? 'local-dev-only-secret' : '');
  if (!s) throw new Error('No secret configured (STORIES_SECRET or SUPABASE_SECRET_KEY)');
  return s;
}

function hmac(purpose, value) {
  return crypto.createHmac('sha256', secret()).update(purpose + ':' + value).digest('base64url');
}

function sign(purpose, id) { return hmac(purpose, id).slice(0, 32); }

function verify(purpose, id, token) {
  if (typeof token !== 'string' || typeof id !== 'string') return false;
  const expected = Buffer.from(sign(purpose, id));
  const given = Buffer.from(token);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function hashOf(purpose, value) { return hmac(purpose, value).slice(0, 24); }

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Signed links in emails. "review" opens the team's page for one story; "remove" is the storyteller's own.
const links = {
  review: (origin, id) => origin + '/api/review?id=' + id + '&t=' + sign('review', id),
  remove: (origin, id) => origin + '/api/remove?id=' + id + '&t=' + sign('remove', id),
  story: (origin, slug) => origin + '/stories/' + slug,
};

module.exports = { send, json, html, methodNotAllowed, readBody, query, clientIp, siteOrigin, sign, verify, hashOf, escapeHtml, links };
