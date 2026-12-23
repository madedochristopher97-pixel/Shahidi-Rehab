'use strict';

/**
 * GET  /api/stories             -> { stories }          every published story, without its full text
 * GET  /api/stories?slug=<slug> -> { story }            one published story, with its full text
 * POST /api/stories             -> { ok, removeUrl }    a new story from the "Write your story" pop-up
 *
 * New stories are saved as "pending" and the team gets an email with a link to review them
 * (api/review.js). Nothing appears on the site until someone approves it there.
 */

const { json, methodNotAllowed, readBody, query, clientIp, siteOrigin, hashOf, escapeHtml, links } = require('./_lib/http');
const { validateSubmission, toPublic, partsOf, painting, ValidationError, SHARED_BY, LANGUAGES } = require('./_lib/model');
const { getStore, NotConfigured } = require('./_lib/store');
const mail = require('./_lib/mail');

const MAX_PER_HOUR = 3;

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET' || req.method === 'HEAD') return await list(req, res);
    if (req.method === 'POST') return await submit(req, res);
    return methodNotAllowed(res, ['GET', 'HEAD', 'POST']);
  } catch (err) {
    if (err instanceof ValidationError) return json(res, 400, { error: err.message, field: err.field });
    if (err.status === 413) return json(res, 413, { error: 'That is too long to send. Please shorten it a little.' });
    if (err.status === 400) return json(res, 400, { error: 'Something was wrong with the form. Please try again.' });
    console.error('[api/stories]', err && err.message ? err.message : err);
    const status = err instanceof NotConfigured ? 503 : 500;
    return json(res, status, { error: 'unavailable' }, 'public, max-age=0, s-maxage=30');
  }
};

async function list(req, res) {
  const store = getStore();
  // Vercel's edge keeps a copy for a minute; browsers always check again, so a removed story
  // disappears for visitors as soon as the edge copy expires.
  const cache = 'public, max-age=0, must-revalidate';
  res.setHeader('Vercel-CDN-Cache-Control', 'max-age=60, stale-while-revalidate=600');

  const slug = query(req).slug;
  if (slug !== undefined) {
    const row = /^[a-z0-9-]{3,60}$/.test(slug) ? await store.getPublishedBySlug(slug) : null;
    return row ? json(res, 200, { story: toPublic(row, { full: true }) }, cache) : json(res, 404, { error: 'not found' }, cache);
  }

  // The latest "Story of the week" leads, then the newest
  const rows = await store.listPublished(500);
  let featured = null;
  rows.forEach((r) => { if (r.featured_at && (!featured || r.featured_at > featured.featured_at)) featured = r; });
  const ordered = featured ? [featured].concat(rows.filter((r) => r !== featured)) : rows;
  return json(res, 200, { stories: ordered.map((r) => toPublic(r, { featured: r === featured })) }, cache);
}

async function submit(req, res) {
  const body = await readBody(req);
  // Spam trap: a hidden field people never see. Pretend it worked so bots learn nothing.
  if (body && body.website) return json(res, 200, { ok: true });

  const store = getStore();
  const ipHash = hashOf('ip', clientIp(req));
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  if ((await store.countRecentFromIp(ipHash, hourAgo)) >= MAX_PER_HOUR) {
    return json(res, 429, { error: 'You have sent a few stories already. Please wait an hour, or WhatsApp us on +254 795 180 704.' });
  }

  const row = validateSubmission(body);
  row.ip_hash = ipHash;
  const saved = await store.insert(row);

  try {
    await notifyTeam(saved, siteOrigin(req));
  } catch (err) {
    // The story is safe in the database; the team can still find it there. Do not fail the visitor.
    console.error('[api/stories] review email failed:', err.message);
  }
  // The writer's own private link, shown once, so nobody has to leave an email to stay in control
  return json(res, 200, { ok: true, removeUrl: links.remove(siteOrigin(req), saved.id) });
}

function notifyTeam(s, origin) {
  const meta = [
    ['Shared by', SHARED_BY[s.shared_by]],
    ['Email (private)', s.email || 'Not given'],
    ['Language', LANGUAGES[s.language]],
    ['Painting', painting(s.painting).name],
  ];
  const body =
    mail.para('“' + s.headline + '”', 'font-family:Georgia,serif;font-size:19px;color:#00335e') +
    '<p style="margin:16px 0;font-size:14px;line-height:1.7;color:#4a5d6d">' +
    meta.map(([k, v]) => '<strong style="color:#14222f">' + escapeHtml(k) + ':</strong> ' + escapeHtml(v)).join('<br>') + '</p>' +
    partsOf(s).map((p) =>
      '<p style="margin:18px 0 4px;font-size:15px;font-weight:bold;color:#3f7b45">' + escapeHtml(p.label) + '</p>' + mail.para(p.text)).join('') +
    mail.button(links.review(origin, s.id), 'Review this story') +
    mail.para('Nothing is on the website until you approve it on that page.', 'font-size:14px;color:#4a5d6d');

  return mail.sendMail({
    to: mail.MODERATOR(),
    subject: 'New story to review: ' + s.headline,
    html: mail.layout('A new story is waiting for you', body),
    replyTo: s.email || undefined,
  });
}
