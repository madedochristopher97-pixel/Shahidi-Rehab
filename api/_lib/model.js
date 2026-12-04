'use strict';

// What a story is: validating a submission, the public shape the site sees, and photo clean-up.

const crypto = require('crypto');

const SHARED_BY = {
  recovery: 'Person in recovery',
  family: 'Family member',
  friend: 'Friend',
  professional: 'Works in recovery',
};
const RECOVERED_FROM = { alcohol: 'Alcohol', drugs: 'Drugs', 'alcohol-drugs': 'Alcohol and drugs', other: 'Something else' };
const LANGUAGES = { en: 'English', sw: 'Kiswahili' };
const NAME_STYLES = ['first-initial', 'first', 'initials', 'anonymous'];
const PARTS = [
  ['part_before', 'before', 'Where I was'],
  ['part_turning', 'turning', 'The turning point'],
  ['part_now', 'now', 'Where I am now'],
  ['part_advice', 'advice', 'What I would tell someone on day one'],
];
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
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

function titleCase(name) {
  return name.split(/(\s+|-)/).map((p) => (/^\p{Ll}/u.test(p) ? p[0].toLocaleUpperCase() + p.slice(1) : p)).join('');
}

function displayName(style, first, last) {
  const f = titleCase(first);
  const l = titleCase(last);
  if (style === 'anonymous' || !f) return 'Anonymous';
  if (style === 'first') return f;
  if (style === 'initials') return f[0].toUpperCase() + '.' + (l ? ' ' + l[0].toUpperCase() + '.' : '');
  return f + (l ? ' ' + l[0].toUpperCase() + '.' : '');
}

function slugFor(name) {
  const base = name === 'Anonymous' ? 'story' : name.normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'story';
  return base + '-' + crypto.randomBytes(3).toString('hex');
}

// Returns the row to insert (without photo) plus the decoded photo, or throws ValidationError.
function validateSubmission(body) {
  const b = body || {};
  const style = NAME_STYLES.includes(b.nameStyle) ? b.nameStyle : 'first-initial';
  const first = oneLine(b.firstName, 40);
  const last = oneLine(b.lastName, 40);
  if (style !== 'anonymous' && !first) throw new ValidationError('firstName', 'Please add your first name, or choose to share anonymously.');
  if (/[0-9@]|https?:/i.test(first + last)) throw new ValidationError('firstName', 'Please use letters only in your name.');

  const sharedBy = String(b.sharedBy || '');
  if (!SHARED_BY[sharedBy]) throw new ValidationError('sharedBy', 'Please choose who is sharing this story.');
  const recoveredFrom = b.recoveredFrom ? String(b.recoveredFrom) : '';
  if (recoveredFrom && !RECOVERED_FROM[recoveredFrom]) throw new ValidationError('recoveredFrom', 'Please choose one of the options.');
  const language = LANGUAGES[b.language] ? b.language : 'en';

  const country = oneLine(b.country, 56);
  if (!country) throw new ValidationError('country', 'Please add the country you live in.');

  const headline = oneLine(b.headline, 140);
  if (headline.length < 10) throw new ValidationError('headline', 'Please write your story in one line (at least a few words).');

  const row = {};
  let total = 0;
  PARTS.forEach(([col, key]) => { row[col] = clean(b[key], 2500) || null; total += row[col] ? row[col].length : 0; });
  if (total < MIN_STORY_CHARS) throw new ValidationError('before', 'Please tell us a little more: answer at least one of the questions in a few sentences.');

  const email = oneLine(b.email, 254).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError('email', 'Please check your email address, or leave it empty.');

  if (b.consentAge !== true) throw new ValidationError('consentAge', 'Please confirm that you are 18 or older.');
  if (b.consentPublish !== true) throw new ValidationError('consentPublish', 'Please tick the box to agree that we can publish your story.');

  let photo = null;
  if (b.photo) {
    if (b.consentPhoto !== true) throw new ValidationError('consentPhoto', 'Please confirm the photo is of you, or that you have permission to share it.');
    photo = decodePhoto(b.photo);
  }

  const name = displayName(style, first, last);
  Object.assign(row, {
    slug: slugFor(name),
    status: 'pending',
    display_name: name,
    full_name: [titleCase(first), titleCase(last)].filter(Boolean).join(' ') || null,
    email: email || null,
    shared_by: sharedBy,
    recovered_from: recoveredFrom || null,
    country,
    language,
    milestone: oneLine(b.milestone, 60) || null,
    headline,
    photo_alt: photo ? (oneLine(b.photoAlt, 140) || null) : null,
  });
  return { row, photo };
}

function decodePhoto(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl));
  if (!m) throw new ValidationError('photo', 'Please choose a photo (JPG, PNG or similar).');
  const bytes = Buffer.from(m[1], 'base64');
  if (bytes.length > MAX_PHOTO_BYTES) throw new ValidationError('photo', 'That photo is too large. Please choose a smaller one.');
  if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new ValidationError('photo', 'That file does not look like a photo.');
  return stripJpegMetadata(bytes);
}

// Drop EXIF/XMP (APP1), IPTC (APP13) and comments, which can carry GPS location, device and names.
// The browser already re-encodes photos (which drops them too); this covers anything sent directly.
function stripJpegMetadata(buf) {
  const out = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new ValidationError('photo', 'That file does not look like a photo.');
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === 0xda) { out.push(buf.subarray(i)); return Buffer.concat(out); } // start of scan: image data follows
    if (marker === 0xd9) break;
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { out.push(buf.subarray(i, i + 2)); i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) throw new ValidationError('photo', 'That photo seems to be damaged. Please try another.');
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!drop) out.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  throw new ValidationError('photo', 'That photo seems to be damaged. Please try another.');
}

function excerpt(row, max) {
  const text = PARTS.map(([col]) => row[col]).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,.;:!?\s]+$/, '') + '...';
}

// The only fields that ever leave the server for the public site.
function toPublic(row, photoUrl, opts) {
  const o = opts || {};
  const out = {
    slug: row.slug,
    name: row.display_name,
    sharedBy: row.shared_by,
    sharedByLabel: SHARED_BY[row.shared_by] || '',
    recoveredFrom: row.recovered_from || null,
    recoveredFromLabel: RECOVERED_FROM[row.recovered_from] || null,
    country: row.country,
    language: row.language,
    milestone: row.milestone || null,
    headline: row.headline,
    excerpt: excerpt(row, 260),
    photoUrl: row.photo_path ? photoUrl(row.photo_path) : null,
    photoAlt: row.photo_alt || null,
    publishedAt: row.published_at,
    verified: !!row.verified,
    featured: !!o.featured,
    reactions: { hope: row.reactions_hope || 0, metoo: row.reactions_metoo || 0, strength: row.reactions_strength || 0 },
  };
  if (o.full) out.parts = PARTS.map(([col, key, label]) => ({ key, label, text: row[col] })).filter((p) => p.text);
  return out;
}

module.exports = {
  SHARED_BY, RECOVERED_FROM, LANGUAGES, PARTS, ValidationError,
  validateSubmission, stripJpegMetadata, displayName, toPublic, excerpt,
};
