// Local store for Where Did I Put It.
// Everything lives in one folder on the user's own machine (WDIP_HOME):
//   items.db   SQLite database (Node's built-in node:sqlite, no dependencies)
//   photos/    copies of the photos people sent, with GPS/EXIF data removed
// Nothing here talks to the network.

import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripJpegMetadata } from './exif.mjs';
import { rankMatches } from './search.mjs';

export function homeDir() {
  return process.env.WDIP_HOME || path.join(os.homedir(), '.where-did-i-put-it');
}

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
`;

export class Store {
  constructor(dir = homeDir(), { now = () => new Date() } = {}) {
    this.dir = dir;
    this.photoDir = path.join(dir, 'photos');
    this.now = now;
    fs.mkdirSync(this.photoDir, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path.join(dir, 'items.db'));
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  close() {
    this.db.close();
  }

  iso() {
    return this.now().toISOString();
  }

  // Copy a photo into the private photo folder, removing location metadata.
  keepPhoto(src) {
    if (!src) return null;
    const abs = path.resolve(src);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      throw new UserError(`I couldn't find the photo at ${src}.`);
    }
    let bytes = fs.readFileSync(abs);
    const ext = (path.extname(abs) || '.jpg').toLowerCase();
    if (ext === '.jpg' || ext === '.jpeg') bytes = stripJpegMetadata(bytes);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const name = `${hash}${ext}`;
    fs.writeFileSync(path.join(this.photoDir, name), bytes, { mode: 0o600 });
    return name;
  }

  photoPath(name) {
    return name ? path.join(this.photoDir, name) : null;
  }

  // Save a new item, or update the place of an item with the same name.
  save({ name, place, photo, notes = '', aliases = [], by = '' }) {
    if (!name || !name.trim()) throw new UserError('What is the item called?');
    if (!place || !place.trim()) throw new UserError(`Where did you put the ${name}?`);
    const existing = this.exact(name);
    if (existing) return { ...this.move({ id: existing.id, place, photo, by, notes }), updated: true };
    const t = this.iso();
    const photoName = this.keepPhoto(photo);
    const res = this.db
      .prepare(
        `INSERT INTO items (name, aliases, place, notes, photo, saved_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(name.trim(), aliases.join(','), place.trim(), notes, photoName, by, t, t);
    const id = Number(res.lastInsertRowid);
    this.db
      .prepare('INSERT INTO moves (item_id, place, photo, moved_by, at) VALUES (?, ?, ?, ?, ?)')
      .run(id, place.trim(), photoName, by, t);
    return { item: this.get(id), updated: false };
  }

  // Record that an item now lives somewhere else. Keeps the old place in history.
  move({ id, name, place, photo, by = '', notes }) {
    const item = id ? this.get(id) : this.resolve(name);
    if (!place || !place.trim()) throw new UserError(`Where is the ${item.name} now?`);
    const t = this.iso();
    const photoName = photo ? this.keepPhoto(photo) : null;
    this.db
      .prepare(
        `UPDATE items SET place = ?, photo = COALESCE(?, photo), notes = COALESCE(?, notes), updated_at = ? WHERE id = ?`,
      )
      .run(place.trim(), photoName, notes ?? null, t, item.id);
    this.db
      .prepare('INSERT INTO moves (item_id, place, photo, moved_by, at) VALUES (?, ?, ?, ?, ?)')
      .run(item.id, place.trim(), photoName, by, t);
    return { item: this.get(item.id), previousPlace: item.place };
  }

  get(id) {
    const row = this.db.prepare('SELECT * FROM items WHERE id = ?').get(id);
    if (!row) throw new UserError(`No item with id ${id}.`);
    return this.decorate(row);
  }

  exact(name) {
    const row = this.db
      .prepare('SELECT * FROM items WHERE lower(name) = lower(?)')
      .get(String(name).trim());
    return row ? this.decorate(row) : null;
  }

  all() {
    return this.db
      .prepare('SELECT * FROM items ORDER BY updated_at DESC')
      .all()
      .map((r) => this.decorate(r));
  }

  // Best matches for a free-text question like "where's my passport?".
  find(query, { limit = 3 } = {}) {
    return rankMatches(query, this.all()).slice(0, limit);
  }

  // One item for commands that change something. Refuses to guess between close matches.
  resolve(name) {
    const exact = this.exact(name);
    if (exact) return exact;
    const hits = this.find(name, { limit: 3 });
    if (hits.length === 0) throw new UserError(`I don't have anything saved called "${name}".`);
    if (hits.length > 1 && hits[1].score >= hits[0].score * 0.8) {
      throw new UserError(
        `"${name}" could mean ${hits.map((h) => h.item.name).join(' or ')}. Which one?`,
      );
    }
    return hits[0].item;
  }

  history(id) {
    return this.db
      .prepare('SELECT place, photo, moved_by, at FROM moves WHERE item_id = ? ORDER BY id DESC')
      .all(id);
  }

  lend({ name, to, days = 14, by = '' }) {
    if (!to || !to.trim()) throw new UserError('Who did you lend it to?');
    let item;
    try {
      item = this.resolve(name);
    } catch (e) {
      // Lending something we never saved: save it as "lent out" so it can still be tracked.
      if (!(e instanceof UserError) || !/don't have anything/.test(e.message)) throw e;
      item = this.save({ name, place: `lent to ${to.trim()}`, by }).item;
    }
    if (item.lentTo) throw new UserError(`The ${item.name} is already with ${item.lentTo.person}.`);
    const lentAt = this.now();
    const due = days ? new Date(lentAt.getTime() + Number(days) * 86400000).toISOString() : null;
    this.db
      .prepare('INSERT INTO lends (item_id, person, lent_at, due_at) VALUES (?, ?, ?, ?)')
      .run(item.id, to.trim(), lentAt.toISOString(), due);
    return { item: this.get(item.id) };
  }

  returned({ name, place }) {
    const item = this.resolve(name);
    if (!item.lentTo) throw new UserError(`The ${item.name} isn't marked as lent to anyone.`);
    this.db
      .prepare('UPDATE lends SET returned_at = ? WHERE item_id = ? AND returned_at IS NULL')
      .run(this.iso(), item.id);
    if (place) this.move({ id: item.id, place });
    return { item: this.get(item.id), from: item.lentTo.person };
  }

  // Lends that are past their due date and haven't been reminded about today.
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
      daysOverdue: Math.floor((Date.parse(nowIso) - Date.parse(r.due_at)) / 86400000),
    }));
  }

  forget(name) {
    const item = this.resolve(name);
    this.db.prepare('DELETE FROM items WHERE id = ?').run(item.id);
    return { forgotten: item.name };
  }

  decorate(row) {
    const lend = this.db
      .prepare(
        'SELECT person, lent_at, due_at FROM lends WHERE item_id = ? AND returned_at IS NULL ORDER BY id DESC LIMIT 1',
      )
      .get(row.id);
    return {
      id: row.id,
      name: row.name,
      aliases: row.aliases ? row.aliases.split(',').filter(Boolean) : [],
      place: row.place,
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
export class UserError extends Error {}
