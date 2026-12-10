import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './lib/config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS champions (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon_url TEXT,
  tile_url TEXT
);
CREATE TABLE IF NOT EXISTS skins (
  id INTEGER PRIMARY KEY,
  champion_id INTEGER NOT NULL REFERENCES champions(id),
  name TEXT NOT NULL,
  rarity TEXT NOT NULL,
  price_rp INTEGER NOT NULL DEFAULT 0,
  price_kind TEXT NOT NULL DEFAULT 'rp',
  availability TEXT NOT NULL DEFAULT 'Available',
  skin_set TEXT,
  release_date TEXT,
  is_prestige INTEGER NOT NULL DEFAULT 0,
  splash_url TEXT,
  tile_url TEXT,
  chroma_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_skins_champion ON skins(champion_id);
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_name TEXT NOT NULL,
  tag_line TEXT NOT NULL,
  region TEXT NOT NULL,
  puuid TEXT,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(game_name, tag_line, region)
);
CREATE TABLE IF NOT EXISTS owned_skins (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  skin_id INTEGER NOT NULL REFERENCES skins(id),
  acquired_at TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  PRIMARY KEY (account_id, skin_id)
);
CREATE TABLE IF NOT EXISTS wishlist (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  skin_id INTEGER NOT NULL REFERENCES skins(id),
  priority INTEGER NOT NULL DEFAULT 2,
  note TEXT,
  PRIMARY KEY (account_id, skin_id)
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  champion_id INTEGER NOT NULL,
  skin_id INTEGER,
  win INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  deaths INTEGER NOT NULL,
  assists INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  queue_id INTEGER,
  played_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS value_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  total_rp INTEGER NOT NULL,
  value_eur REAL NOT NULL,
  resale_eur REAL NOT NULL,
  UNIQUE(account_id, day)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export type Db = DatabaseSync;

export function openDb(file: string = config.dbFile): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  // Migration : base créée avant l'ajout de champions.tile_url.
  const cols = db.prepare('PRAGMA table_info(champions)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'tile_url')) db.exec('ALTER TABLE champions ADD COLUMN tile_url TEXT');
  return db;
}

/** Exécute `fn` dans une transaction. */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
