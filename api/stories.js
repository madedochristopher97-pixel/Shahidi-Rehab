'use strict';

/**
 * GET  /api/stories  -> { stories, featured, stats }   published stories for the hub and the home carousel
 * POST /api/stories  -> { ok: true }                    a new story from the Share your story form
 *
 * New stories are saved as "pending" and the team gets an email with a link to review them
 * (api/review.js). Nothing appears on the site until someone approves it there.
 */

const { json, methodNotAllowed, readBody, clientIp, siteOrigin, hashOf, escapeHtml, links } = require('./_lib/http');
const { validateSubmission, toPublic, ValidationError, SHARED_BY, RECOVERED_FROM, LANGUAGES, PARTS } = require('./_lib/model');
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
    if (err.status === 413) return json(res, 413, { error: 'That is too large to send. Please choose a smaller photo.' });
    if (err.status === 400) return json(res, 400, { error: 'Something was wrong with the form. Please try again.' });
    console.error('[api/stories]', err && err.message ? err.message : err);
    const status = err instanceof NotConfigured ? 503 : 500;
    return json(res, status, { error: 'unavailable' }, 'public, max-age=0, s-maxage=30');
  }
};

async function list(req, res) {
  const store = getStore();
  const rows = await store.listPublished(500);
  let featured = null;
  rows.forEach((r) => { if (r.featured_at && (!featured || r.featured_at > featured.featured_at)) featured = r; });

  const stories = rows.map((r) => toPublic(r, store.photoUrl, { featured: featured && r.id === featured.id }));
  const countries = new Set(rows.map((r) => r.country.trim().toLowerCase()));
  const reactions = stories.reduce((n, s) => n + s.reactions.hope + s.reactions.metoo + s.reactions.strength, 0);

  // Vercel's edge keeps a copy for a minute; browsers always check again, so a removed story
  // disappears for visitors as soon as the edge copy expires.
  res.setHeader('Vercel-CDN-Cache-Control', 'max-age=60, stale-while-revalidate=600');
  return json(res, 200, {
    stories,
    featured: featured ? featured.slug : null,
    stats: { stories: rows.length, countries: countries.size, reactions },
  }, 'public, max-age=0, must-revalidate');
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

  const { row, photo } = validateSubmission(body);
  row.ip_hash = ipHash;
  if (photo) row.photo_path = await store.putPhoto(photo);
  const saved = await store.insert(row);

  try {
    await notifyTeam(saved, siteOrigin(req), store);
  } catch (err) {
    // The story is safe in the database; the team can still find it there. Do not fail the visitor.
    console.error('[api/stories] review email failed:', err.message);
  }
  return json(res, 200, { ok: true });
}

function notifyTeam(s, origin, store) {
  const meta = [
    ['Name shown', s.display_name],
    ['Full name (private)', s.full_name || 'Not given'],
    ['Email (private)', s.email || 'Not given'],
    ['Country', s.country],
    ['Sharing as', SHARED_BY[s.shared_by]],
    ['Recovery from', RECOVERED_FROM[s.recovered_from] || 'Not given'],
    ['Milestone', s.milestone || 'Not given'],
    ['Language', LANGUAGES[s.language]],
  ];
  const body =
    mail.para('“' + s.headline + '”', 'font-family:Georgia,serif;font-size:19px;color:#00335e') +
    (s.photo_path ? '<p style="margin:16px 0"><img src="' + escapeHtml(store.photoUrl(s.photo_path)) + '" alt="" style="max-width:100%;border-radius:10px"></p>' : '') +
    '<p style="margin:16px 0;font-size:14px;line-height:1.7;color:#4a5d6d">' +
    meta.map(([k, v]) => '<strong style="color:#14222f">' + escapeHtml(k) + ':</strong> ' + escapeHtml(v)).join('<br>') + '</p>' +
    PARTS.filter(([col]) => s[col]).map(([col, , label]) =>
      '<p style="margin:18px 0 4px;font-size:13px;font-weight:bold;color:#3f7b45;text-transform:uppercase;letter-spacing:.04em">' + escapeHtml(label) + '</p>' + mail.para(s[col])).join('') +
    mail.button(links.review(origin, s.id), 'Review this story') +
    mail.para('Nothing is on the website until you approve it on that page.', 'font-size:14px;color:#4a5d6d');

  return mail.sendMail({
    to: mail.MODERATOR(),
    subject: 'New story to review: ' + s.display_name + ' (' + s.country + ')',
    html: mail.layout('A new story is waiting for you', body),
    replyTo: s.email || undefined,
  });
}
