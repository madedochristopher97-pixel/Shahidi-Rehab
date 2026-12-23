'use strict';

// What a story is: validating a submission, and the public shape the site sees.
// Stories are always anonymous: no name, country or photo is asked for, stored or shown.

const crypto = require('crypto');
// The one list of paintings a storyteller can choose from (also read by js/stories.js)
const PAINTINGS = require('../../data/paintings.json');

const SHARED_BY = {
  recovery: 'Someone in recovery',
  family: 'A family member',
  friend: 'A friend',
  professional: 'Someone who works in recovery',
};
const LANGUAGES = { en: 'English', sw: 'Kiswahili' };
// [column, form field, heading for someone in recovery, heading for everyone else]
const PARTS = [
  ['part_before', 'before', 'Where I was', 'What it was like before'],
  ['part_turning', 'turning', 'The turning point', 'The turning point'],
  ['part_now', 'now', 'Where I am now', 'What it is like now'],
  ['part_advice', 'advice', 'What I would tell someone on day one', 'What I would tell someone on day one'],
];
const MAX_PART = 2500;
const MIN_STORY_CHARS = 100;

class ValidationError extends Error {
  constructor(field, message) { super(message); this.field = field; this.status = 400; }
}

// Trim, drop control characters, keep paragraphs but no runs of blank lines.
function clean(value, max) {
  if (value == null) return '';
  let s = String(value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '');
  s = s.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return max ? s.slice(0, max) : s;
}

function oneLine(value, max) { return clean(value, max).replace(/\s*\n\s*/g, ' '); }

function painting(id) { return PAINTINGS.find((p) => p.id === id) || PAINTINGS[0]; }

// Returns the row to insert, or throws ValidationError.
function validateSubmission(body) {
  const b = body || {};
  const sharedBy = String(b.sharedBy || '');
  if (!Object.hasOwn(SHARED_BY, sharedBy)) throw new ValidationError('sharedBy', 'Please choose who is telling this story.');

  const row = {};
  let total = 0;
  PARTS.forEach(([col, key]) => { row[col] = clean(b[key], MAX_PART) || null; total += row[col] ? row[col].length : 0; });
  if (total < MIN_STORY_CHARS) throw new ValidationError('before', 'Please tell us a little more: answer at least one of the questions in a few sentences.');

  const headline = oneLine(b.headline, 140);
  if (headline.length < 10) throw new ValidationError('headline', 'Please write your story in one line (at least a few words).');
  if (!PAINTINGS.some((p) => p.id === b.painting)) throw new ValidationError('painting', 'Please choose a painting for your story.');

  const email = oneLine(b.email, 254).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError('email', 'Please check your email address, or leave it empty.');

  if (b.consentAge !== true) throw new ValidationError('consentAge', 'Please confirm that you are 18 or older.');
  if (b.consentPublish !== true) throw new ValidationError('consentPublish', 'Please tick the box to agree that we can publish your story.');

  return Object.assign(row, {
    slug: 'story-' + crypto.randomBytes(4).toString('hex'),
    status: 'pending',
    shared_by: sharedBy,
    language: Object.hasOwn(LANGUAGES, String(b.language)) ? b.language : 'en',
    headline,
    painting: b.painting,
    email: email || null,
  });
}

// [heading, text] for each question that was answered
function partsOf(row) {
  const own = row.shared_by === 'recovery';
  return PARTS.filter(([col]) => row[col]).map(([col, key, mine, theirs]) => ({ key, label: own ? mine : theirs, text: row[col] }));
}

function excerpt(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,.;:!?\s]+$/, '') + '...';
}

// The only fields that ever leave the server for the public site.
function toPublic(row, opts) {
  const o = opts || {};
  const parts = partsOf(row);
  const text = parts.map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim();
  const out = {
    slug: row.slug,
    sharedByLabel: SHARED_BY[row.shared_by] || '',
    language: row.language,
    headline: row.headline,
    excerpt: excerpt(text, 420),
    minutes: Math.max(1, Math.round(text.split(' ').length / 200)),
    painting: painting(row.painting).id,
    publishedAt: row.published_at,
    verified: !!row.verified,
    featured: !!o.featured,
    reactions: { hope: row.reactions_hope || 0, metoo: row.reactions_metoo || 0, strength: row.reactions_strength || 0 },
  };
  if (o.full) out.parts = parts;
  return out;
}

module.exports = { SHARED_BY, LANGUAGES, ValidationError, validateSubmission, painting, partsOf, toPublic, excerpt };
