'use strict';

/**
 * GET /stories/<slug>  (vercel.json rewrites it to /api/story?slug=<slug>)
 *
 * The Stories page with one story already open. The page is stories.html itself; this only swaps in
 * the story's own title and quote, so WhatsApp, Facebook and search engines show the right preview
 * (they do not run JavaScript), and hands the story to js/stories.js, which opens the reader.
 */

const fs = require('fs');
const path = require('path');
const { send, methodNotAllowed, query, escapeHtml } = require('./_lib/http');
const { toPublic, excerpt } = require('./_lib/model');
const { getStore } = require('./_lib/store');

const SITE = 'https://www.restorarehabcenter.com';
let template = null;

function loadTemplate() {
  if (!template || process.env.STORIES_DEV_DIR) {
    template = fs.readFileSync(path.join(__dirname, '..', 'stories.html'), 'utf8');
  }
  return template;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, ['GET', 'HEAD']);
  const slug = String(query(req).slug || '');
  try {
    const row = /^[a-z0-9-]{3,60}$/.test(slug) ? await getStore().getPublishedBySlug(slug) : null;
    if (!row) return notFound(res);
    return send(res, 200, render(toPublic(row, { full: true })), {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': 'max-age=60, stale-while-revalidate=600',
    });
  } catch (err) {
    console.error('[api/story]', err && err.message ? err.message : err);
    return notFound(res);
  }
};

function notFound(res) {
  res.statusCode = 302;
  res.setHeader('Location', '/stories?missing=1');
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

function render(s) {
  const url = SITE + '/stories/' + s.slug;
  const title = '“' + s.headline + '”';
  const desc = 'A recovery story, shared anonymously on Restora. ' + excerpt(s.excerpt, 150);
  const meta = { url, title, description: desc };

  const noscript = '<noscript><article class="container"' + (s.language === 'sw' ? ' lang="sw"' : '') + '><h2>' + escapeHtml(title) + '</h2>' +
    s.parts.map((p) => '<h3>' + escapeHtml(p.label) + '</h3>' + p.text.split(/\n{2,}/).map((t) => '<p>' + escapeHtml(t) + '</p>').join('')).join('') +
    '</article></noscript>';
  const data = '<script type="application/json" data-story>' + JSON.stringify(s).replace(/</g, '\\u003c') + '</script>';

  // Replacements are functions, so a "$" in someone's story is never treated as a pattern
  return loadTemplate()
    .replace(/<title>[^<]*<\/title>/, () => '<title>' + escapeHtml(title) + ' | Restora Centre for Recovery</title>')
    .replace(/(<link rel="canonical" href=")[^"]*/, (m, a) => a + escapeHtml(url))
    .replace(/(<meta name="description" content=")[^"]*/, (m, a) => a + escapeHtml(desc))
    .replace(/(<meta (?:property|name)="(?:og|twitter):(url|title|description)" content=")[^"]*/g, (m, a, key) => a + escapeHtml(meta[key]))
    .replace('<!-- story -->', () => data + noscript);
}
