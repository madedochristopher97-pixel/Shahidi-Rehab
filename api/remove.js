'use strict';

/**
 * /api/remove?id=...&t=...   The storyteller's private link (sent when their story goes live).
 * GET asks "are you sure?"; the POST deletes the story, its photo and its reactions for good.
 */

const { html, methodNotAllowed, readBody, query, verify, escapeHtml } = require('./_lib/http');
const { getStore } = require('./_lib/store');
const { page } = require('./_lib/page');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  try {
    const params = req.method === 'POST' ? Object.assign({}, query(req), await readBody(req)) : query(req);
    const id = String(params.id || '');
    const t = String(params.t || '');
    if (!verify('remove', id, t)) return html(res, 403, page('Link not valid', '<div class="card"><h1>This link is not valid</h1><p>Please use the link from your email, or contact us on +254 795 180 704 and we will remove your story.</p></div>'));

    const store = getStore();
    const story = await store.getById(id);
    if (!story) return html(res, 200, page('Story removed', '<div class="card"><h1>Your story has been removed</h1><p>It is no longer on the Restora website. Thank you for having shared it.</p></div>'));

    if (req.method === 'POST') {
      if (story.photo_path) await store.deletePhoto(story.photo_path);
      await store.remove(story.id);
      return html(res, 200, page('Story removed', '<div class="card"><h1>Your story has been removed</h1><p>Your story and photo have been deleted. It can take a few minutes to disappear everywhere on the site.</p><p><a href="/">Back to Restora</a></p></div>'));
    }

    return html(res, 200, page('Remove your story',
      '<div class="card"><h1>Remove your story?</h1>' +
      '<p class="quote">&ldquo;' + escapeHtml(story.headline) + '&rdquo;</p>' +
      '<p>This deletes your story, your photo and its reactions from the Restora website. It cannot be undone, but you are always welcome to share again.</p>' +
      '<form method="post"><input type="hidden" name="id" value="' + escapeHtml(id) + '"><input type="hidden" name="t" value="' + escapeHtml(t) + '">' +
      '<div class="actions"><button class="danger" type="submit">Yes, remove my story</button></div></form>' +
      '<p class="small" style="margin-top:18px">Changed your mind? Just close this page.</p></div>'));
  } catch (err) {
    console.error('[api/remove]', err && err.message ? err.message : err);
    return html(res, 500, page('Something went wrong', '<div class="card"><h1>Something went wrong</h1><p>Please try again, or call us on +254 795 180 704 and we will remove it for you.</p></div>'));
  }
};
