'use strict';

/**
 * GET /stories/<slug>  (vercel.json rewrites it to /api/story?slug=<slug>)
 *
 * Renders one published story into templates/story.html on the server, so WhatsApp, Facebook and
 * search engines see the real title, quote and photo in the link preview (they do not run JavaScript).
 */

const fs = require('fs');
const path = require('path');
const { send, methodNotAllowed, query, escapeHtml } = require('./_lib/http');
const { toPublic } = require('./_lib/model');
const { getStore } = require('./_lib/store');

const SITE = 'https://www.restorarehabcenter.com';
const DEFAULT_OG = SITE + '/images/og-stories.jpg';
let template = null;

function loadTemplate() {
  if (!template || process.env.STORIES_DEV_DIR) {
    template = fs.readFileSync(path.join(__dirname, '..', 'templates', 'story.html'), 'utf8');
  }
  return template;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, ['GET', 'HEAD']);
  const slug = String(query(req).slug || '');
  try {
    const store = getStore();
    const row = /^[a-z0-9-]{3,60}$/.test(slug) ? await store.getPublishedBySlug(slug) : null;
    if (!row) return notFound(res);
    const s = toPublic(row, store.photoUrl, { full: true });
    // Published stories are public pages, so unlike the review and remove tools they may be indexed
    return send(res, 200, render(s), {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': 'max-age=300, stale-while-revalidate=600',
    });
  } catch (err) {
    console.error('[api/story]', err && err.message ? err.message : err);
    return notFound(res);
  }
};

function notFound(res) {
  res.statusCode = 302;
  res.setHeader('Location', '/stories.html?missing=1');
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

const ICONS = {
  hope: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6Z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5Z"/>',
  metoo: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.4 2.8-5.4 5.5-5.4s4.9 2 5.5 5.4"/><circle cx="17" cy="9" r="2.6"/><path d="M15.6 14.8c2.4-.3 4.3 1.4 4.9 4.6"/>',
  strength: '<path d="M12 20s-7.5-4.4-7.5-10A4.5 4.5 0 0 1 12 7.3 4.5 4.5 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
};
const REACTIONS = [['hope', 'This gave me hope'], ['metoo', 'Me too'], ['strength', 'Sending strength']];

function reactionsHtml(s) {
  return '<div class="react" data-react="' + escapeHtml(s.slug) + '" role="group" aria-label="React to this story">' +
    REACTIONS.map(([k, label]) =>
      '<button type="button" class="react-btn" data-kind="' + k + '" aria-pressed="false">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[k] + '</svg>' +
      '<span class="react-label">' + label + '</span><span class="react-count">' + (s.reactions[k] || 0) + '</span></button>').join('') +
    '</div>';
}

function initials(name) {
  if (!name || name === 'Anonymous') return '';
  return name.replace(/\./g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function tone(slug) {
  let h = 0;
  for (let i = 0; i < slug.length; i += 1) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return 'tone-' + (h % 4);
}

function portrait(s) {
  if (s.photoUrl) {
    return '<figure class="tale-portrait"><img src="' + escapeHtml(s.photoUrl) + '" alt="' + escapeHtml(s.photoAlt || 'Photo shared by ' + s.name) + '" width="720" height="720" decoding="async"></figure>';
  }
  const ini = initials(s.name);
  return '<figure class="tale-portrait tale-mono ' + tone(s.slug) + '" aria-hidden="true">' +
    (ini ? '<span>' + escapeHtml(ini) + '</span>' : '<svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' + ICONS.hope + '</svg>') +
    '</figure>';
}

function longDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
}

function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,.;:!?\s]+$/, '') + '...';
}

function render(s) {
  const url = SITE + '/stories/' + s.slug;
  const shareText = '“' + s.headline + '” ' + (s.name === 'Anonymous' ? 'A recovery story' : s.name + '’s recovery story') + ' on Restora';
  const title = s.name === 'Anonymous' ? 'A recovery story from ' + s.country : s.name + '’s recovery story';
  const desc = '“' + s.headline + '” ' + clip(s.excerpt || '', 150);
  const metaTop = [s.sharedByLabel, s.recoveredFromLabel ? 'Recovery from ' + s.recoveredFromLabel.toLowerCase() : null, s.country].filter(Boolean);

  const article =
    '<article class="tale" data-story="' + escapeHtml(s.slug) + '"' + (s.language === 'sw' ? ' lang="sw"' : '') + '>' +
    '<div class="container tale-inner">' +
    '<a class="tale-back" href="/stories.html"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>All stories</a>' +
    '<header class="tale-head">' + portrait(s) +
    '<div class="tale-intro"><p class="tale-kicker">' + metaTop.map(escapeHtml).join(' &middot; ') + '</p>' +
    '<h1 class="tale-quote">&ldquo;' + escapeHtml(s.headline) + '&rdquo;</h1>' +
    '<p class="tale-byline"><strong>' + escapeHtml(s.name) + '</strong>' +
    (s.milestone ? '<span>' + escapeHtml(s.milestone) + '</span>' : '') +
    '<span>Shared <time datetime="' + escapeHtml(s.publishedAt) + '">' + longDate(s.publishedAt) + '</time></span>' +
    (s.verified ? '<span class="tale-verified"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Checked by the Restora team</span>' : '') +
    '</p></div></header>' +
    '<div class="tale-body">' + s.parts.map((p) =>
      '<section><h2>' + escapeHtml(p.label) + '</h2>' + escapeHtml(p.text).split(/\n{2,}/).map((para) => '<p>' + para.replace(/\n/g, '<br>') + '</p>').join('') + '</section>').join('') +
    '</div>' +
    '<div class="tale-actions">' + reactionsHtml(s) +
    '<div class="share" data-share data-url="' + escapeHtml(url) + '" data-text="' + escapeHtml(shareText) + '">' +
    '<span class="share-label">Share this story</span>' +
    '<a class="share-btn" data-net="whatsapp" href="https://wa.me/?text=' + encodeURIComponent(shareText + ' ' + url) + '" target="_blank" rel="noopener">WhatsApp</a>' +
    '<a class="share-btn" data-net="facebook" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url) + '" target="_blank" rel="noopener">Facebook</a>' +
    '<a class="share-btn" data-net="x" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText) + '&amp;url=' + encodeURIComponent(url) + '" target="_blank" rel="noopener">X</a>' +
    '<button type="button" class="share-btn" data-copy>Copy link</button></div></div>' +
    '<aside class="tale-help"><strong>Struggling right now?</strong> You do not have to wait. Call or WhatsApp <a href="tel:+254795180704">+254 795 180 704</a>, any time of day or night. In an emergency, call <a href="tel:999">999</a> or <a href="tel:112">112</a>.</aside>' +
    '</div></article>';

  const ogImage = s.photoUrl ? (s.photoUrl.charAt(0) === '/' ? SITE + s.photoUrl : s.photoUrl) : DEFAULT_OG;
  return loadTemplate()
    .split('{{TITLE}}').join(escapeHtml(title + ' | Restora Centre for Recovery'))
    .split('{{OG_TITLE}}').join(escapeHtml(title))
    .split('{{DESCRIPTION}}').join(escapeHtml(desc))
    .split('{{URL}}').join(escapeHtml(url))
    .split('{{OG_IMAGE}}').join(escapeHtml(ogImage))
    .split('{{OG_IMAGE_ALT}}').join(escapeHtml(s.photoUrl ? (s.photoAlt || 'Photo shared by ' + s.name) : 'Real recovery stories, shared on Restora'))
    .split('{{ARTICLE}}').join(article); // last, so nothing a storyteller writes is treated as a placeholder
}

module.exports.reactionsHtml = reactionsHtml;
