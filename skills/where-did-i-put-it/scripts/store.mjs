// Local store for Where Did I Put It.
// Everything lives in one folder on the user's own machine (WDIP_HOME):
//   items.db   SQLite database (Node's built-in node:sqlite, no dependencies)
//   photos/    private copies of the photos people sent, with location metadata removed
// Nothing here talks to the network.

import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripMetadata } from './exif.mjs';
import { rankMatches, rankPlaces, roomOf } from './search.mjs';

export function homeDir() {
  const env = process.env.WDIP_HOME;
  if (env) return path.resolve(env.startsWith('~') ? path.join(os.homedir(), env.slice(1)) : env);
  return path.join(os.homedir(), '.where-did-i-put-it');
}

export const LIMITS = { name: 120, place: 400, notes: 1000, person: 80, photoBytes: 25 * 1024 * 1024 };
const PHOTO_TYPES = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.gif']);
const DAY = 86400000;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  photo TEXT,
  saved_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  place TEXT NOT NULL,
  photo TEXT,
  moved_by TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  person TEXT NOT NULL,
  lent_at TEXT NOT NULL,
  due_at TEXT,
  returned_at TEXT,
  reminded_at TEXT
);
CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  item_id INTEGER,
  data TEXT NOT NULL DEFAULT '{}',
  at TEXT NOT NULL,
  undone INTEGER NOT NULL DEFAULT 0
);
`;

export class Store {
  constructor(dir = homeDir(), { now = () => new Date() } = {}) {
    this.dir = dir;
    this.photoDir = path.join(dir, 'photos');
    this.now = now;
    fs.mkdirSync(this.photoDir, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path.join(dir, 'items.db'));
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL;');
    this.db.exec(SCHEMA);
  }

  close() {
    this.db.close();
  }

  iso() {
    return this.now().toISOString();
  }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  log(kind, itemId, data = {}) {
    this.db
      .prepare('INSERT INTO actions (kind, item_id, data, at) VALUES (?, ?, ?, ?)')
      .run(kind, itemId, JSON.stringify(data), this.iso());
  }

  // Copy a photo into the private photo folder, removing location metadata.
  keepPhoto(src) {
    if (!src || src === true) return null;
    const abs = path.resolve(String(src));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      throw new UserError(`I couldn't open the photo (${path.basename(String(src))}). Could you send it again?`);
    }
    const ext = (path.extname(abs) || '.jpg').toLowerCase();
    if (!PHOTO_TYPES.has(ext)) throw new UserError(`I can keep JPEG, PNG, WebP, HEIC or GIF photos, not ${ext} files.`);
    if (fs.statSync(abs).size > LIMITS.photoBytes) throw new UserError('That photo is over 25 MB. Could you send a smaller one?');
    const bytes = stripMetadata(fs.readFileSync(abs), ext);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const name = `${hash}${ext === '.jpeg' ? '.jpg' : ext}`;
    const dest = path.join(this.photoDir, name);
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, bytes, { mode: 0o600 });
    return name;
  }

  photoPath(name) {
    return name ? path.join(this.photoDir, name) : null;
  }

  // Save a new item, or record a move if an item with the same name exists.
  save({ name, place, photo, notes = '', aliases = [], by = '' }) {
    name = clean(name, 'name');
    place = clean(place, 'place');
    if (!name) throw new UserError('What is the item called?');
    if (!place) throw new UserError(`Where did you put the ${name}?`);
    notes = clean(notes, 'notes');
    by = clean(by, 'person');
    const existing = this.exact(name);
    if (existing) {
      const r = this.move({ id: existing.id, place, photo, by, notes: notes || undefined });
      if (aliases.length) this.addAliases(existing.id, aliases);
      return { ...r, item: this.get(existing.id), updated: true };
    }
    const photoName = this.keepPhoto(photo);
    return this.tx(() => {
      const t = this.iso();
      const res = this.db
        .prepare(
          `INSERT INTO items (name, aliases, place, notes, photo, saved_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(name, normAliases(aliases).join(','), place, notes, photoName, by, t, t);
      const id = Number(res.lastInsertRowid);
      this.db
        .prepare('INSERT INTO moves (item_id, place, photo, moved_by, at) VALUES (?, ?, ?, ?, ?)')
        .run(id, place, photoName, by, t);
      this.log('save', id);
      return { item: this.get(id), updated: false };
    });
  }

  // Record that an item now lives somewhere else. Keeps the old place in history.
  move({ id, name, place, photo, by = '', notes }) {
    const item = id ? this.get(id) : this.resolve(name);
    place = clean(place, 'place');
    if (!place) throw new UserError(`Where is the ${item.name} now?`);
    const photoName = photo ? this.keepPhoto(photo) : null;
    return this.tx(() => {
      const t = this.iso();
      const before = this.db.prepare('SELECT place, photo, notes, updated_at FROM items WHERE id = ?').get(item.id);
      this.db
        .prepare('UPDATE items SET place = ?, photo = COALESCE(?, photo), notes = COALESCE(?, notes), updated_at = ? WHERE id = ?')
        .run(place, photoName, notes === undefined ? null : clean(notes, 'notes'), t, item.id);
      const m = this.db
        .prepare('INSERT INTO moves (item_id, place, photo, moved_by, at) VALUES (?, ?, ?, ?, ?)')
        .run(item.id, place, photoName, clean(by, 'person'), t);
      this.log('move', item.id, { before, moveId: Number(m.lastInsertRowid) });
      return { item: this.get(item.id), previousPlace: item.place };
    });
  }

  rename({ name, to }) {
    const item = this.resolve(name);
    to = clean(to, 'name');
    if (!to) throw new UserError('What should I call it instead?');
    const clash = this.exact(to);
    if (clash && clash.id !== item.id) throw new UserError(`I already have something called "${clash.name}".`);
    this.tx(() => {
      this.db.prepare('UPDATE items SET name = ?, updated_at = ? WHERE id = ?').run(to, this.iso(), item.id);
      this.addAliases(item.id, [item.name]);
      this.log('rename', item.id, { from: item.name });
    });
    return { item: this.get(item.id), from: item.name };
  }

  addAliases(id, aliases) {
    const row = this.db.prepare('SELECT aliases FROM items WHERE id = ?').get(id);
    const all = normAliases([...(row.aliases ? row.aliases.split(',') : []), ...aliases]);
    this.db.prepare('UPDATE items SET aliases = ? WHERE id = ?').run(all.join(','), id);
  }

  get(id) {
    const row = this.db.prepare('SELECT * FROM items WHERE id = ?').get(id);
    if (!row) throw new UserError(`No item with id ${id}.`);
    return this.decorate(row);
  }

  exact(name) {
    const n = String(name ?? '').trim().toLowerCase();
    if (!n) return null;
    const row =
      this.db.prepare('SELECT * FROM items WHERE lower(name) = ?').get(n) ||
      this.db
        .prepare("SELECT * FROM items WHERE ',' || lower(aliases) || ',' LIKE ?")
        .get(`%,${n.replace(/[%_,]/g, '')},%`);
    return row ? this.decorate(row) : null;
  }

  all() {
    return this.db
      .prepare('SELECT * FROM items ORDER BY updated_at DESC, id DESC')
      .all()
      .map((r) => this.decorate(r));
  }

  // Best matches for a free-text question like "where's my passport?".
  find(query, { limit = 3 } = {}) {
    return rankMatches(query, this.all()).slice(0, limit);
  }

  // Everything kept in a place: "what's in the loft?"
  inPlace(query, { limit = 50 } = {}) {
    return rankPlaces(query, this.all()).slice(0, limit);
  }

  // One item for commands that change something. Refuses to guess between close matches.
  resolve(name) {
    if (!name || name === true || !String(name).trim()) throw new UserError('Which item do you mean?');
    const exact = this.exact(name);
    if (exact) return exact;
    // Only act on items whose own name covers most of the words, never on a match in notes or the place.
    const hits = this.find(name, { limit: 10 }).filter((h) => h.nameCover >= 0.6).slice(0, 3);
    if (hits.length === 0) throw new UserError(`I don't have anything saved called "${name}".`, 'not_found');
    if (hits.length > 1 && hits[1].score >= hits[0].score * 0.8) {
      throw new UserError(`"${name}" could mean ${listOr(hits.map((h) => h.item.name))}. Which one?`, 'ambiguous');
    }
    return hits[0].item;
  }

  history(id) {
    return this.db
      .prepare('SELECT place, photo, moved_by AS movedBy, at FROM moves WHERE item_id = ? ORDER BY id DESC')
      .all(id)
      .map((h) => ({ ...h, photo: this.photoPath(h.photo) }));
  }

  lend({ name, to, days = 14, by = '' }) {
    to = clean(to, 'person');
    if (!to) throw new UserError('Who did you lend it to?');
    const d = days === true || days === undefined || days === null || days === '' ? 14 : Number(days);
    if (!Number.isFinite(d) || d < 0 || d > 3650) throw new UserError('How many days until you want it back?');
    let item;
    try {
      item = this.resolve(name);
    } catch (e) {
      // Lending something never saved: save it as lent out so it can still be tracked.
      if (!(e instanceof UserError) || e.code !== 'not_found') throw e;
      item = this.save({ name, place: `lent to ${to}`, by }).item;
    }
    if (item.lentTo) throw new UserError(`The ${item.name} is already with ${item.lentTo.person}.`);
    const lentAt = this.now();
    const due = d ? new Date(lentAt.getTime() + d * DAY).toISOString() : null;
    this.tx(() => {
      const r = this.db
        .prepare('INSERT INTO lends (item_id, person, lent_at, due_at) VALUES (?, ?, ?, ?)')
        .run(item.id, to, lentAt.toISOString(), due);
      this.log('lend', item.id, { lendId: Number(r.lastInsertRowid) });
    });
    return { item: this.get(item.id) };
  }

  returned({ name, place, by = '' }) {
    const item = this.resolve(name);
    if (!item.lentTo) throw new UserError(`The ${item.name} isn't marked as lent to anyone.`);
    const lend = this.db
      .prepare('SELECT id FROM lends WHERE item_id = ? AND returned_at IS NULL ORDER BY id DESC LIMIT 1')
      .get(item.id);
    this.tx(() => {
      this.db.prepare('UPDATE lends SET returned_at = ? WHERE id = ?').run(this.iso(), lend.id);
      this.log('return', item.id, { lendId: lend.id });
    });
    if (place && place !== true) this.move({ id: item.id, place, by });
    return { item: this.get(item.id), from: item.lentTo.person };
  }

  // Lends past their due date that haven't been reminded about today.
  due({ markReminded = false } = {}) {
    const nowIso = this.iso();
    const today = nowIso.slice(0, 10);
    const rows = this.db
      .prepare(
        `SELECT l.*, i.name FROM lends l JOIN items i ON i.id = l.item_id
         WHERE l.returned_at IS NULL AND l.due_at IS NOT NULL AND l.due_at <= ?
           AND (l.reminded_at IS NULL OR substr(l.reminded_at, 1, 10) < ?)
         ORDER BY l.due_at`,
      )
      .all(nowIso, today);
    if (markReminded) {
      const mark = this.db.prepare('UPDATE lends SET reminded_at = ? WHERE id = ?');
      for (const r of rows) mark.run(nowIso, r.id);
    }
    return rows.map((r) => ({
      item: r.name,
      person: r.person,
      lentAt: r.lent_at,
      dueAt: r.due_at,
      daysLent: Math.floor((Date.parse(nowIso) - Date.parse(r.lent_at)) / DAY),
      daysOverdue: Math.floor((Date.parse(nowIso) - Date.parse(r.due_at)) / DAY),
    }));
  }

  // Undo the most recent change that hasn't been undone.
  undo() {
    const a = this.db.prepare('SELECT * FROM actions WHERE undone = 0 ORDER BY id DESC LIMIT 1').get();
    if (!a) throw new UserError("There's nothing to undo.");
    const data = JSON.parse(a.data);
    const exists = a.item_id && this.db.prepare('SELECT 1 FROM items WHERE id = ?').get(a.item_id);
    let summary;
    this.tx(() => {
      if (!exists) summary = 'That item was already forgotten, so there was nothing to undo.';
      else if (a.kind === 'save') {
        const it = this.get(a.item_id);
        this.db.prepare('DELETE FROM items WHERE id = ?').run(a.item_id);
        summary = `Removed "${it.name}".`;
      } else if (a.kind === 'move') {
        const b = data.before;
        this.db
          .prepare('UPDATE items SET place = ?, photo = ?, notes = ?, updated_at = ? WHERE id = ?')
          .run(b.place, b.photo, b.notes, b.updated_at, a.item_id);
        this.db.prepare('DELETE FROM moves WHERE id = ?').run(data.moveId);
        summary = `Moved "${this.get(a.item_id).name}" back to ${b.place}.`;
      } else if (a.kind === 'lend') {
        this.db.prepare('DELETE FROM lends WHERE id = ?').run(data.lendId);
        summary = `"${this.get(a.item_id).name}" is no longer marked as lent.`;
      } else if (a.kind === 'return') {
        this.db.prepare('UPDATE lends SET returned_at = NULL WHERE id = ?').run(data.lendId);
        summary = `"${this.get(a.item_id).name}" is marked as lent again.`;
      } else if (a.kind === 'rename') {
        this.db.prepare('UPDATE items SET name = ? WHERE id = ?').run(data.from, a.item_id);
        summary = `Renamed it back to "${data.from}".`;
      }
      this.db.prepare('UPDATE actions SET undone = 1 WHERE id = ?').run(a.id);
    });
    return { undone: a.kind, summary };
  }

  forget(name) {
    const item = this.resolve(name);
    this.db.prepare('DELETE FROM items WHERE id = ?').run(item.id);
    this.removeUnusedPhotos();
    return { forgotten: item.name };
  }

  removeUnusedPhotos() {
    const used = new Set(
      this.db
        .prepare('SELECT photo FROM items WHERE photo IS NOT NULL UNION SELECT photo FROM moves WHERE photo IS NOT NULL')
        .all()
        .map((r) => r.photo),
    );
    for (const f of fs.readdirSync(this.photoDir)) if (!used.has(f)) fs.rmSync(path.join(this.photoDir, f), { force: true });
  }

  stats() {
    const items = this.all();
    return {
      items: items.length,
      withPhotos: items.filter((i) => i.photo).length,
      lentOut: items.filter((i) => i.lentTo).length,
      overdue: items.filter((i) => i.lentTo?.dueAt && i.lentTo.dueAt <= this.iso()).length,
      people: [...new Set(items.map((i) => i.savedBy).filter(Boolean))],
      rooms: [...new Set(items.map((i) => i.room).filter(Boolean))],
    };
  }

  // Everything, as plain JSON. Photos stay in the photos folder next to it.
  export() {
    return {
      exportedAt: this.iso(),
      folder: this.dir,
      items: this.all().map((i) => ({
        ...i,
        photo: i.photo ? path.basename(i.photo) : null,
        history: this.history(i.id).map((h) => ({ ...h, photo: h.photo ? path.basename(h.photo) : null })),
      })),
    };
  }

  decorate(row) {
    const lend = this.db
      .prepare('SELECT person, lent_at, due_at FROM lends WHERE item_id = ? AND returned_at IS NULL ORDER BY id DESC LIMIT 1')
      .get(row.id);
    return {
      id: row.id,
      name: row.name,
      aliases: row.aliases ? row.aliases.split(',').filter(Boolean) : [],
      place: row.place,
      room: roomOf(row.place),
      notes: row.notes,
      photo: this.photoPath(row.photo),
      savedBy: row.saved_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lentTo: lend ? { person: lend.person, lentAt: lend.lent_at, dueAt: lend.due_at } : null,
    };
  }
}

// An error meant to be read by the person in the chat, not a crash.
export class UserError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function clean(v, field) {
  if (v === undefined || v === null || v === true) return '';
  const s = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > LIMITS[field]) throw new UserError(`That ${field} is too long (over ${LIMITS[field]} characters). Could you shorten it?`);
  return s;
}

function normAliases(list) {
  return [...new Set(list.filter((a) => typeof a === 'string').map((a) => a.replace(/,/g, ' ').trim().toLowerCase()).filter(Boolean))];
}

function listOr(names) {
  return names.length <= 2 ? names.join(' or ') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}
