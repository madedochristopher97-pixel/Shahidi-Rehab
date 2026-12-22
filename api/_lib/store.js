'use strict';

// Where stories live. Production: Supabase (Postgres via its REST API, photos in Storage), called
// with plain fetch so the site needs no npm packages. Local preview: a JSON file in STORIES_DEV_DIR.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BUCKET = 'story-photos';
const PUBLIC_COLUMNS = [
  'id', 'slug', 'status', 'created_at', 'published_at', 'featured_at', 'verified', 'display_name', 'shared_by',
  'recovered_from', 'country', 'language', 'milestone', 'headline', 'part_before', 'part_turning', 'part_now',
  'part_advice', 'photo_path', 'photo_alt', 'reactions_hope', 'reactions_metoo', 'reactions_strength',
].join(',');

class NotConfigured extends Error {}

function newPhotoName() { return crypto.randomBytes(16).toString('hex') + '.jpg'; }

/* ---------------- Supabase ---------------- */

function supabaseStore(url, key) {
  const base = url.replace(/\/+$/, '');
  // New "sb_secret_..." keys go in the apikey header only; legacy service_role JWTs also as a bearer token.
  const auth = { apikey: key };
  if (/^eyJ/.test(key)) auth.Authorization = 'Bearer ' + key;

  async function rest(method, pathAndQuery, body, extraHeaders) {
    const res = await fetch(base + '/rest/v1/' + pathAndQuery, {
      method,
      headers: Object.assign({ 'Content-Type': 'application/json', Accept: 'application/json' }, auth, extraHeaders || {}),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error('Supabase ' + method + ' ' + pathAndQuery.split('?')[0] + ' failed: HTTP ' + res.status + ' ' + text.slice(0, 300));
    return text ? JSON.parse(text) : null;
  }

  const enc = encodeURIComponent;
  return {
    kind: 'supabase',
    photoUrl: (p) => base + '/storage/v1/object/public/' + BUCKET + '/' + p,
    async insert(row) {
      const rows = await rest('POST', 'stories', row, { Prefer: 'return=representation' });
      return rows[0];
    },
    async update(id, patch) {
      const rows = await rest('PATCH', 'stories?id=eq.' + enc(id), patch, { Prefer: 'return=representation' });
      return rows[0] || null;
    },
    async remove(id) {
      await rest('DELETE', 'stories?id=eq.' + enc(id));
    },
    async getById(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const rows = await rest('GET', 'stories?id=eq.' + enc(id) + '&limit=1');
      return rows[0] || null;
    },
    async getPublishedBySlug(slug) {
      const rows = await rest('GET', 'stories?select=' + PUBLIC_COLUMNS + '&status=eq.published&slug=eq.' + enc(slug) + '&limit=1');
      return rows[0] || null;
    },
    async listPublished(limit) {
      return rest('GET', 'stories?select=' + PUBLIC_COLUMNS + '&status=eq.published&order=published_at.desc&limit=' + (limit || 500));
    },
    async countRecentFromIp(ipHash, sinceIso) {
      const rows = await rest('GET', 'stories?select=id&ip_hash=eq.' + enc(ipHash) + '&created_at=gte.' + enc(sinceIso) + '&limit=20');
      return rows.length;
    },
    async react(id, kind, voter) {
      return rest('POST', 'rpc/add_story_reaction', { p_story: id, p_kind: kind, p_voter: voter });
    },
    async putPhoto(bytes) {
      const name = new Date().toISOString().slice(0, 7) + '/' + newPhotoName();
      const res = await fetch(base + '/storage/v1/object/' + BUCKET + '/' + name, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' }, auth),
        body: bytes,
      });
      if (!res.ok) throw new Error('Supabase photo upload failed: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 300));
      return name;
    },
    async deletePhoto(p) {
      const res = await fetch(base + '/storage/v1/object/' + BUCKET + '/' + p, { method: 'DELETE', headers: auth });
      if (!res.ok && res.status !== 404) throw new Error('Supabase photo delete failed: HTTP ' + res.status);
    },
  };
}

/* ---------------- Local file store (development only) ---------------- */

function fileStore(dir) {
  const dbFile = path.join(dir, 'stories.json');
  const photoDir = path.join(dir, 'photos');
  fs.mkdirSync(photoDir, { recursive: true });
  const load = () => (fs.existsSync(dbFile) ? JSON.parse(fs.readFileSync(dbFile, 'utf8')) : { stories: [], reactions: [] });
  const save = (db) => fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));

  return {
    kind: 'file',
    photoUrl: (p) => '/dev-uploads/photos/' + p,
    async insert(row) {
      const db = load();
      const full = Object.assign({
        id: crypto.randomUUID(), created_at: new Date().toISOString(), published_at: null, featured_at: null,
        verified: false, photo_path: null, reactions_hope: 0, reactions_metoo: 0, reactions_strength: 0,
      }, row);
      db.stories.push(full);
      save(db);
      return full;
    },
    async update(id, patch) {
      const db = load();
      const s = db.stories.find((x) => x.id === id);
      if (!s) return null;
      Object.assign(s, patch);
      save(db);
      return s;
    },
    async remove(id) {
      const db = load();
      db.stories = db.stories.filter((x) => x.id !== id);
      db.reactions = db.reactions.filter((r) => r.story_id !== id);
      save(db);
    },
    async getById(id) { return load().stories.find((x) => x.id === id) || null; },
    async getPublishedBySlug(slug) { return load().stories.find((x) => x.slug === slug && x.status === 'published') || null; },
    async listPublished(limit) {
      return load().stories.filter((x) => x.status === 'published')
        .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))).slice(0, limit || 500);
    },
    async countRecentFromIp(ipHash, sinceIso) {
      return load().stories.filter((x) => x.ip_hash === ipHash && x.created_at >= sinceIso).length;
    },
    async react(id, kind, voter) {
      const db = load();
      const s = db.stories.find((x) => x.id === id && x.status === 'published');
      if (!s) return null;
      const col = 'reactions_' + kind;
      if (!db.reactions.some((r) => r.story_id === id && r.kind === kind && r.voter === voter)) {
        db.reactions.push({ story_id: id, kind, voter });
        s[col] += 1;
        save(db);
      }
      return s[col];
    },
    async putPhoto(bytes) {
      const name = newPhotoName();
      fs.writeFileSync(path.join(photoDir, name), bytes);
      return name;
    },
    async deletePhoto(p) {
      const f = path.join(photoDir, path.basename(p));
      if (fs.existsSync(f)) fs.unlinkSync(f);
    },
  };
}

function getStore() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  if (process.env.STORIES_DEV_DIR) return fileStore(process.env.STORIES_DEV_DIR);
  throw new NotConfigured('Stories storage is not configured (SUPABASE_URL and SUPABASE_SECRET_KEY)');
}

module.exports = { getStore, NotConfigured };
