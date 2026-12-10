import type { Db } from '../db.js';
import type { SettingsDTO, SkinDTO, ValuationDTO } from '../../../shared/types.js';
import { config } from '../lib/config.js';
import { DEFAULT_SETTINGS, computeValuation, type ValuationSkin } from './valuation.js';

/* ───────────── Réglages ───────────── */

export function getSettings(db: Db): SettingsDTO {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const stored: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      stored[r.key] = JSON.parse(r.value);
    } catch {
      /* valeur illisible : ignorée */
    }
  }
  return { ...DEFAULT_SETTINGS, eurPerRp: config.defaultEurPerRp, ...stored } as SettingsDTO;
}

export function saveSettings(db: Db, patch: Partial<SettingsDTO>): SettingsDTO {
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
  );
  for (const [k, v] of Object.entries(patch)) stmt.run(k, JSON.stringify(v));
  return getSettings(db);
}

/* ───────────── Skins ───────────── */

export interface SkinRow {
  id: number;
  champion_id: number;
  champion_name: string;
  champion_key: string;
  name: string;
  rarity: string;
  price_rp: number;
  price_kind: 'rp' | 'special';
  availability: string;
  skin_set: string | null;
  release_date: string | null;
  is_prestige: number;
  splash_url: string | null;
  tile_url: string | null;
  chroma_count: number;
  acquired_at: string | null;
  owned: number | null;
  wl_priority: number | null;
}

export const SKIN_SELECT = `
  SELECT s.*, c.name AS champion_name, c.key AS champion_key,
         o.acquired_at AS acquired_at, (o.skin_id IS NOT NULL) AS owned, w.priority AS wl_priority
  FROM skins s
  JOIN champions c ON c.id = s.champion_id
  LEFT JOIN owned_skins o ON o.skin_id = s.id AND o.account_id = ?
  LEFT JOIN wishlist w ON w.skin_id = s.id AND w.account_id = ?`;

export function rowToSkin(r: SkinRow): SkinDTO {
  return {
    id: r.id,
    championId: r.champion_id,
    championName: r.champion_name,
    championKey: r.champion_key,
    name: r.name,
    rarity: r.rarity,
    priceRp: r.price_rp,
    priceKind: r.price_kind,
    availability: r.availability,
    skinSet: r.skin_set,
    releaseDate: r.release_date,
    isPrestige: !!r.is_prestige,
    splashUrl: r.splash_url,
    tileUrl: r.tile_url,
    chromaCount: r.chroma_count,
    owned: !!r.owned,
    acquiredAt: r.acquired_at,
    wishlistPriority: r.wl_priority,
  };
}

/* ───────────── Valeur ───────────── */

export function ownedSkinsForValuation(db: Db, accountId: number): ValuationSkin[] {
  const rows = db
    .prepare(
      `SELECT s.id, s.name, c.name AS champion_name, s.rarity, s.price_rp, s.price_kind,
              s.availability, s.is_prestige, s.tile_url
       FROM owned_skins o JOIN skins s ON s.id = o.skin_id JOIN champions c ON c.id = s.champion_id
       WHERE o.account_id = ?`,
    )
    .all(accountId) as Record<string, any>[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    championName: r.champion_name,
    rarity: r.rarity,
    priceRp: r.price_rp,
    priceKind: r.price_kind,
    availability: r.availability,
    isPrestige: !!r.is_prestige,
    tileUrl: r.tile_url,
  }));
}

export function valuationFor(db: Db, accountId: number): ValuationDTO {
  return computeValuation(ownedSkinsForValuation(db, accountId), getSettings(db));
}

/** Enregistre (ou met à jour) l'instantané de valeur du jour pour le compte. */
export function recordSnapshot(db: Db, accountId: number): void {
  const v = valuationFor(db, accountId);
  const day = new Date().toISOString().slice(0, 10);
  db.prepare(
    `INSERT INTO value_snapshots (account_id, day, total_rp, value_eur, resale_eur) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(account_id, day) DO UPDATE SET total_rp=excluded.total_rp,
       value_eur=excluded.value_eur, resale_eur=excluded.resale_eur`,
  ).run(accountId, day, v.totalRp, v.adjustedEur, v.resaleEur);
}
