import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(config.uploadsDir, { recursive: true });

export const db = new DatabaseSync(path.join(config.dataDir, 'wardrobe.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  image         TEXT NOT NULL,
  thumb         TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  category      TEXT NOT NULL DEFAULT 'top',
  subcategory   TEXT NOT NULL DEFAULT '',
  colors        TEXT NOT NULL DEFAULT '[]',
  pattern       TEXT NOT NULL DEFAULT 'solid',
  material      TEXT NOT NULL DEFAULT '',
  seasons       TEXT NOT NULL DEFAULT '["spring","summer","autumn","winter"]',
  formality     INTEGER NOT NULL DEFAULT 2,
  styles        TEXT NOT NULL DEFAULT '[]',
  brand         TEXT NOT NULL DEFAULT '',
  price         REAL,
  notes         TEXT NOT NULL DEFAULT '',
  favorite      INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'active',
  in_laundry    INTEGER NOT NULL DEFAULT 0,
  ai_tagged     INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS outfits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL DEFAULT '',
  item_ids   TEXT NOT NULL,
  occasion   TEXT NOT NULL DEFAULT '',
  reasoning  TEXT NOT NULL DEFAULT '',
  tip        TEXT NOT NULL DEFAULT '',
  source     TEXT NOT NULL DEFAULT 'manual',
  favorite   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wear_log (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  date      TEXT NOT NULL,
  outfit_id INTEGER REFERENCES outfits(id) ON DELETE SET NULL,
  item_ids  TEXT NOT NULL,
  note      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS wishlist (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT '',
  reason     TEXT NOT NULL DEFAULT '',
  priority   TEXT NOT NULL DEFAULT 'medium',
  price      REAL,
  status     TEXT NOT NULL DEFAULT 'want',
  source     TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     TEXT NOT NULL,
  value   TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
`);

// Multi-user migration: every wardrobe row belongs to a user. Rows created before accounts
// existed have user_id NULL and are claimed by the first account that registers.
for (const table of ['items', 'outfits', 'wear_log', 'wishlist']) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes('user_id')) db.exec(`ALTER TABLE ${table} ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_user ON ${table}(user_id)`);
}

export function claimOrphans(userId) {
  for (const table of ['items', 'outfits', 'wear_log', 'wishlist']) db.prepare(`UPDATE ${table} SET user_id = ? WHERE user_id IS NULL`).run(userId);
  for (const { key, value } of db.prepare('SELECT key, value FROM settings').all())
    db.prepare('INSERT OR IGNORE INTO user_settings (user_id, key, value) VALUES (?, ?, ?)').run(userId, key, value);
}

const JSON_FIELDS = ['colors', 'seasons', 'styles', 'item_ids'];
const BOOL_FIELDS = ['favorite', 'in_laundry', 'ai_tagged'];

/** Turn a DB row into an API object (parse JSON columns, ints → booleans). */
export function hydrate(row) {
  if (!row) return row;
  const out = { ...row };
  for (const f of JSON_FIELDS) if (f in out) out[f] = JSON.parse(out[f]);
  for (const f of BOOL_FIELDS) if (f in out) out[f] = !!out[f];
  return out;
}

export function getSetting(userId, key, fallback = null) {
  const row = db.prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?').get(userId, key);
  return row ? JSON.parse(row.value) : fallback;
}

export function setSetting(userId, key, value) {
  db.prepare('INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value')
    .run(userId, key, JSON.stringify(value));
}

/** Items enriched with wear statistics, used by the stylist and stats. */
export function itemsWithWear(userId, { includeInactive = false } = {}) {
  const items = db.prepare(
    `SELECT * FROM items WHERE user_id = ? ${includeInactive ? '' : "AND status = 'active'"} ORDER BY created_at DESC, id DESC`
  ).all(userId).map(hydrate);
  const wear = new Map();
  for (const log of db.prepare('SELECT date, item_ids FROM wear_log WHERE user_id = ?').all(userId)) {
    for (const id of JSON.parse(log.item_ids)) {
      const w = wear.get(id) ?? { times_worn: 0, last_worn: null };
      w.times_worn++;
      if (!w.last_worn || log.date > w.last_worn) w.last_worn = log.date;
      wear.set(id, w);
    }
  }
  return items.map((it) => ({ ...it, ...(wear.get(it.id) ?? { times_worn: 0, last_worn: null }) }));
}

/** YYYY-MM-DD in the server's local timezone (wear logs are per calendar day, not UTC). */
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
