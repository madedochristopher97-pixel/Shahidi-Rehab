'use strict';

/**
 * POST /api/react  { slug, kind: 'hope' | 'metoo' | 'strength' }  ->  { count }
 * One of each reaction per visitor per story. Visitors are told apart by a salted hash of their
 * IP address and browser, never stored as-is, and nobody needs an account.
 */

const { json, methodNotAllowed, readBody, clientIp, hashOf } = require('./_lib/http');
const { getStore, NotConfigured } = require('./_lib/store');

const KINDS = ['hope', 'metoo', 'strength'];

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  try {
    const body = await readBody(req);
    const slug = String(body.slug || '');
    const kind = String(body.kind || '');
    if (!KINDS.includes(kind) || !/^[a-z0-9-]{3,60}$/.test(slug)) return json(res, 400, { error: 'bad request' });

    const store = getStore();
    const story = await store.getPublishedBySlug(slug);
    if (!story) return json(res, 404, { error: 'not found' });

    const voter = hashOf('voter', clientIp(req) + '|' + (req.headers['user-agent'] || ''));
    const count = await store.react(story.id, kind, voter);
    return json(res, 200, { count });
  } catch (err) {
    console.error('[api/react]', err && err.message ? err.message : err);
    return json(res, err instanceof NotConfigured ? 503 : 500, { error: 'unavailable' });
  }
};
