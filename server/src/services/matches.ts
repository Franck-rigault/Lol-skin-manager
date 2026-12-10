import { tx, type Db } from '../db.js';
import type { MatchDTO, Region, SyncResultDTO, UnplayedDTO } from '../../../shared/types.js';
import type { RiotApi, RiotMatch } from './riot.js';
import { computeStats, type StatMatch } from './stats.js';

export interface AccountRow {
  id: number;
  game_name: string;
  tag_line: string;
  region: Region;
  puuid: string | null;
}

export function getAccount(db: Db, id: number): AccountRow | undefined {
  return db.prepare('SELECT id, game_name, tag_line, region, puuid FROM accounts WHERE id = ?').get(id) as AccountRow | undefined;
}

/** Clé de stockage : une même partie peut concerner deux de mes comptes, d'où le préfixe. */
const rowId = (accountId: number, matchId: string) => `${accountId}_${matchId}`;

export interface MappedMatch {
  matchId: string;
  championId: number;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  durationSec: number;
  items: number[];
  queueId: number;
  playedAt: string;
}

/** Extrait de la partie Riot les données du joueur `puuid` ; null si le joueur n'y figure pas. */
export function mapMatch(m: RiotMatch, puuid: string): MappedMatch | null {
  const p = m.info.participants.find((x) => x.puuid === puuid);
  if (!p) return null;
  return {
    matchId: m.metadata.matchId,
    championId: p.championId,
    win: p.win,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    durationSec: m.info.gameDuration,
    items: [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6],
    queueId: m.info.queueId,
    playedAt: new Date(m.info.gameCreation).toISOString(),
  };
}

/**
 * Récupère les dernières parties du compte et ne télécharge que celles absentes du cache
 * (une partie terminée ne change jamais).
 */
export async function syncMatches(db: Db, riot: RiotApi, accountId: number, count = 20): Promise<SyncResultDTO> {
  const acc = getAccount(db, accountId);
  if (!acc) throw Object.assign(new Error('Compte introuvable'), { statusCode: 404 });

  let puuid = acc.puuid;
  if (!puuid) {
    puuid = (await riot.getAccountByRiotId(acc.game_name, acc.tag_line, acc.region)).puuid;
    db.prepare('UPDATE accounts SET puuid = ? WHERE id = ?').run(puuid, accountId);
  }

  const ids = await riot.getMatchIds(puuid, acc.region, count);
  const known = new Set(
    (db.prepare('SELECT id FROM matches WHERE account_id = ?').all(accountId) as { id: string }[]).map((r) => r.id),
  );
  const missing = ids.filter((id) => !known.has(rowId(accountId, id)));

  const insert = db.prepare(
    `INSERT OR IGNORE INTO matches (id, account_id, champion_id, win, kills, deaths, assists, duration_sec, items, queue_id, played_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let fetched = 0;
  for (const id of missing) {
    const mapped = mapMatch(await riot.getMatch(id, acc.region), puuid);
    if (!mapped) continue;
    tx(db, () =>
      insert.run(
        rowId(accountId, id), accountId, mapped.championId, mapped.win ? 1 : 0, mapped.kills, mapped.deaths,
        mapped.assists, mapped.durationSec, JSON.stringify(mapped.items), mapped.queueId, mapped.playedAt,
      ),
    );
    fetched++;
  }
  const total = (db.prepare('SELECT COUNT(*) AS n FROM matches WHERE account_id = ?').get(accountId) as { n: number }).n;
  return { fetched, cached: ids.length - missing.length, total };
}

/**
 * Parties en cache, avec le skin présumé : le choix explicite (matches.skin_id) sinon l'unique skin
 * possédé pour ce champion. Si plusieurs skins sont possédés, on ne devine pas (skinId null).
 */
const MATCH_SELECT = `
  SELECT m.id, m.champion_id, m.win, m.kills, m.deaths, m.assists, m.duration_sec, m.items, m.queue_id, m.played_at,
         c.name AS champion_name, c.key AS champion_key, c.icon_url AS champion_icon,
         s.id AS skin_id, s.name AS skin_name
  FROM matches m
  LEFT JOIN champions c ON c.id = m.champion_id
  LEFT JOIN skins s ON s.id = COALESCE(
    m.skin_id,
    (SELECT CASE WHEN COUNT(*) = 1 THEN MIN(os.skin_id) END
       FROM owned_skins os JOIN skins sk ON sk.id = os.skin_id
       WHERE os.account_id = m.account_id AND sk.champion_id = m.champion_id))
  WHERE m.account_id = ?
  ORDER BY m.played_at DESC`;

interface MatchRow {
  id: string;
  champion_id: number;
  win: number;
  kills: number;
  deaths: number;
  assists: number;
  duration_sec: number;
  items: string;
  queue_id: number | null;
  played_at: string;
  champion_name: string | null;
  champion_key: string | null;
  champion_icon: string | null;
  skin_id: number | null;
  skin_name: string | null;
}

function loadMatches(db: Db, accountId: number): MatchDTO[] {
  return (db.prepare(MATCH_SELECT).all(accountId) as unknown as MatchRow[]).map((r) => ({
    matchId: r.id.slice(r.id.indexOf('_') + 1),
    championId: r.champion_id,
    championName: r.champion_name ?? `Champion ${r.champion_id}`,
    championKey: r.champion_key ?? '',
    championIcon: r.champion_icon,
    skinId: r.skin_id,
    skinName: r.skin_name,
    win: !!r.win,
    kills: r.kills,
    deaths: r.deaths,
    assists: r.assists,
    durationSec: r.duration_sec,
    items: JSON.parse(r.items) as number[],
    queueId: r.queue_id,
    playedAt: r.played_at,
  }));
}

export const listMatches = (db: Db, accountId: number, limit = 20) => loadMatches(db, accountId).slice(0, limit);

export function statsFor(db: Db, accountId: number) {
  const all: StatMatch[] = loadMatches(db, accountId).map((m) => ({
    championId: m.championId, championName: m.championName, win: m.win,
    kills: m.kills, deaths: m.deaths, assists: m.assists, skinId: m.skinId, skinName: m.skinName,
  }));
  return computeStats(all);
}

/**
 * Skins possédés dont le champion n'apparaît dans aucune partie en cache : de l'argent « dormant ».
 * Limité aux parties synchronisées — un skin peut avoir servi avant.
 */
export function unplayedSkins(db: Db, accountId: number): UnplayedDTO {
  const matchesAnalyzed = (db.prepare('SELECT COUNT(*) AS n FROM matches WHERE account_id = ?').get(accountId) as { n: number }).n;
  const rows = db
    .prepare(
      `SELECT s.id, s.name, c.name AS champion_name, s.rarity, s.price_rp, s.tile_url, o.acquired_at
       FROM owned_skins o JOIN skins s ON s.id = o.skin_id JOIN champions c ON c.id = s.champion_id
       WHERE o.account_id = ?
         AND NOT EXISTS (SELECT 1 FROM matches m WHERE m.account_id = o.account_id AND m.champion_id = s.champion_id)
       ORDER BY s.price_rp DESC, s.name`,
    )
    .all(accountId) as Record<string, any>[];
  const items = rows.map((r) => ({
    id: r.id, name: r.name, championName: r.champion_name, rarity: r.rarity,
    priceRp: r.price_rp, tileUrl: r.tile_url, acquiredAt: r.acquired_at,
  }));
  return { matchesAnalyzed, totalRp: items.reduce((n, s) => n + s.priceRp, 0), items };
}
