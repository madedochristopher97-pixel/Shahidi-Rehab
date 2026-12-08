'use strict';

/**
 * /api/review?id=...&t=...   The team's page for one story, opened from the "Review this story" email.
 *
 * GET shows the story and buttons; only a POST (a button press) changes anything, so link scanners in
 * email apps that open links automatically can never approve or decline a story.
 * The signed token in the link is the permission: whoever has the email can review that one story.
 */

const { html, send, methodNotAllowed, readBody, query, verify, siteOrigin, escapeHtml, links } = require('./_lib/http');
const { SHARED_BY, RECOVERED_FROM, LANGUAGES, PARTS } = require('./_lib/model');
const { getStore } = require('./_lib/store');
const { page } = require('./_lib/page');
const mail = require('./_lib/mail');

const DONE = {
  approved: 'Published. The story is on the Stories page now (it can take a minute to appear).',
  featured: 'Published as Story of the week.',
  declined: 'Declined. The photo has been deleted and nothing was published.',
  unpublished: 'Taken down. The story is back waiting for review and is no longer on the site.',
  saved: 'Saved.',
};

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  try {
    const params = req.method === 'POST' ? Object.assign({}, query(req), await readBody(req)) : query(req);
    const id = String(params.id || '');
    const t = String(params.t || '');
    if (!verify('review', id, t)) return html(res, 403, page('Link not valid', '<div class="card"><h1>This link is not valid</h1><p>Please open the review link from the original email again.</p></div>'));

    const store = getStore();
    let story = await store.getById(id);
    if (!story) return html(res, 404, page('Not found', '<div class="card"><h1>This story is no longer here</h1><p>It may have been removed by the person who wrote it.</p></div>'));

    if (req.method === 'POST') {
      const done = await act(store, story, String(params.action || ''), params.verified === 'on', siteOrigin(req));
      return send(res, 303, '', { Location: '/api/review?id=' + id + '&t=' + t + '&done=' + done, 'Cache-Control': 'no-store' });
    }
    return html(res, 200, render(story, store, id, t, String(params.done || ''), siteOrigin(req)));
  } catch (err) {
    console.error('[api/review]', err && err.message ? err.message : err);
    return html(res, 500, page('Something went wrong', '<div class="card"><h1>Something went wrong</h1><p>Please try again in a minute.</p></div>'));
  }
};

async function act(store, s, action, verified, origin) {
  const now = new Date().toISOString();
  if (action === 'approve' || action === 'approve-feature') {
    const firstTime = !s.published_at;
    // ip_hash only exists for the hourly spam limit, so it is not kept once the story is reviewed.
    const patch = { status: 'published', verified, published_at: s.published_at || now, ip_hash: null };
    if (action === 'approve-feature') patch.featured_at = now;
    const updated = await store.update(s.id, patch);
    if (firstTime && updated.email) {
      try { await tellStoryteller(updated, origin); } catch (err) { console.error('[api/review] storyteller email failed:', err.message); }
    }
    return action === 'approve' ? 'approved' : 'featured';
  }
  if (action === 'feature') { await store.update(s.id, { featured_at: now }); return 'featured'; }
  if (action === 'verified') { await store.update(s.id, { verified }); return 'saved'; }
  if (action === 'unpublish') { await store.update(s.id, { status: 'pending', featured_at: null }); return 'unpublished'; }
  if (action === 'decline') {
    if (s.photo_path) await store.deletePhoto(s.photo_path);
    // Keep only what is needed to remember the decision; drop the private details.
    await store.update(s.id, { status: 'declined', photo_path: null, email: null, full_name: null, ip_hash: null, featured_at: null });
    return 'declined';
  }
  return 'saved';
}

function tellStoryteller(s, origin) {
  const url = links.story(origin, s.slug);
  const wa = 'https://wa.me/?text=' + encodeURIComponent('My recovery story is on Restora: ' + url);
  const body =
    mail.para('Thank you for sharing your story. It is now on the Restora website, where it can help someone who is where you once were.') +
    mail.button(url, 'See your story') +
    '<p style="margin:0 0 12px;font-size:14px;color:#4a5d6d">Want to share it? <a href="' + escapeHtml(wa) + '" style="color:#00335e">Send it on WhatsApp</a> or copy this link: ' + escapeHtml(url) + '</p>' +
    mail.para('If you ever want it taken down, use this private link. It removes your story and photo straight away:', 'font-size:14px;color:#4a5d6d;margin-top:18px') +
    '<p style="margin:0 0 12px;font-size:14px"><a href="' + escapeHtml(links.remove(origin, s.id)) + '" style="color:#00335e">Remove my story</a></p>' +
    mail.para('Please keep this email private: anyone who has this link can remove your story.', 'font-size:14px;color:#4a5d6d');
  return mail.sendMail({ to: s.email, subject: 'Your story is live on Restora', html: mail.layout('Your story is live', body) });
}

function render(s, store, id, t, done, origin) {
  const status = { pending: 'Waiting for review', published: 'Published', declined: 'Declined', removed: 'Removed' }[s.status] || s.status;
  const meta = [
    ['Name shown', s.display_name], ['Full name (private)', s.full_name], ['Email (private)', s.email],
    ['Country', s.country], ['Sharing as', SHARED_BY[s.shared_by]], ['Recovery from', RECOVERED_FROM[s.recovered_from]],
    ['Milestone', s.milestone], ['Language', LANGUAGES[s.language]], ['Sent', new Date(s.created_at).toUTCString()],
  ].filter(([, v]) => v);

  const hidden = '<input type="hidden" name="id" value="' + escapeHtml(id) + '"><input type="hidden" name="t" value="' + escapeHtml(t) + '">';
  const verifiedBox = '<label class="check"><input type="checkbox" name="verified"' + (s.verified ? ' checked' : '') + '>' +
    '<span>We have spoken with this person. Shows &ldquo;Checked by the Restora team&rdquo; on the story.</span></label>';

  let actions = '';
  if (s.status === 'pending') {
    actions = '<form method="post">' + hidden + verifiedBox + '<div class="actions">' +
      '<button class="primary" name="action" value="approve">Approve and publish</button>' +
      '<button class="secondary" name="action" value="approve-feature">Publish as Story of the week</button>' +
      '<button class="danger" name="action" value="decline" onclick="return confirm(\'Decline this story? The photo will be deleted.\')">Decline</button></div></form>';
  } else if (s.status === 'published') {
    actions = '<p><a href="' + escapeHtml(links.story(origin, s.slug)) + '" target="_blank" rel="noopener">See it on the website</a></p>' +
      '<form method="post">' + hidden + verifiedBox + '<div class="actions">' +
      '<button class="secondary" name="action" value="verified">Save</button>' +
      '<button class="secondary" name="action" value="feature">Make it Story of the week</button>' +
      '<button class="danger" name="action" value="unpublish">Take it down</button></div></form>';
  }

  return page('Review a story',
    (DONE[done] ? '<p class="note" role="status">' + escapeHtml(DONE[done]) + '</p>' : '') +
    '<div class="card"><span class="status ' + escapeHtml(s.status) + '">' + escapeHtml(status) + '</span>' +
    (s.photo_path ? '<img class="photo" src="' + escapeHtml(store.photoUrl(s.photo_path)) + '" alt="' + escapeHtml(s.photo_alt || '') + '">' : '') +
    '<p class="quote">&ldquo;' + escapeHtml(s.headline) + '&rdquo;</p>' +
    '<p class="meta">' + meta.map(([k, v]) => '<b>' + escapeHtml(k) + ':</b> ' + escapeHtml(v)).join('<br>') + '</p>' +
    PARTS.filter(([col]) => s[col]).map(([col, , label]) => '<h2>' + escapeHtml(label) + '</h2><p>' + escapeHtml(s[col]).replace(/\n/g, '<br>') + '</p>').join('') +
    '</div><div class="card"><h1>Your decision</h1>' +
    '<p class="small">Before approving, check that the story does not name other people, include phone numbers or links, or describe drug use in a way that could hurt someone in early recovery. If someone sounds at risk, please call them first if they left an email.</p>' +
    (actions || '<p>No actions for a ' + escapeHtml(status.toLowerCase()) + ' story.</p>') + '</div>');
}
