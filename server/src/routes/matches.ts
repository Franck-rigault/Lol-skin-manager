import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { RankDTO } from '../../../shared/types.js';
import type { RiotApi } from '../services/riot.js';
import { getAccount, listMatches, statsFor, syncMatches, unplayedSkins } from '../services/matches.js';

const idParam = z.object({ id: z.coerce.number().int() });

let versionCache: { v: string; at: number } | null = null;

/** Dernière version de Data Dragon (pour les icônes d'objets), mise en cache 6 h. */
async function ddragonVersion(): Promise<string> {
  if (versionCache && Date.now() - versionCache.at < 6 * 3600_000) return versionCache.v;
  const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const v = ((await res.json()) as string[])[0];
  versionCache = { v, at: Date.now() };
  return v;
}

export function matchRoutes(app: FastifyInstance, db: Db, riot: RiotApi) {
  const need = (id: number) => {
    const acc = getAccount(db, id);
    if (!acc) throw Object.assign(new Error('Compte introuvable'), { statusCode: 404 });
    return acc;
  };

  app.get('/api/meta', async () => {
    try {
      return { ddragonVersion: await ddragonVersion() };
    } catch {
      return { ddragonVersion: versionCache?.v ?? null }; // hors ligne : pas d'icônes d'objets
    }
  });

  app.post('/api/accounts/:id/matches/sync', async (req) => {
    const { id } = idParam.parse(req.params);
    const { count } = z.object({ count: z.number().int().min(1).max(100).default(20) }).parse(req.body ?? {});
    need(id);
    return syncMatches(db, riot, id, count);
  });

  app.get('/api/accounts/:id/matches', async (req) => {
    const { id } = idParam.parse(req.params);
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(200).default(20) }).parse(req.query);
    need(id);
    return listMatches(db, id, limit);
  });

  app.get('/api/accounts/:id/stats', async (req) => {
    const { id } = idParam.parse(req.params);
    need(id);
    return statsFor(db, id);
  });

  app.get('/api/accounts/:id/unplayed', async (req) => {
    const { id } = idParam.parse(req.params);
    need(id);
    return unplayedSkins(db, id);
  });

  /** Rang actuel (appel direct à Riot ; nécessite que le compte ait été synchronisé au moins une fois). */
  app.get('/api/accounts/:id/rank', async (req): Promise<RankDTO[]> => {
    const { id } = idParam.parse(req.params);
    const acc = need(id);
    if (!acc.puuid) return [];
    const entries = await riot.getRank(acc.puuid, acc.region);
    return entries.map((e) => ({
      queueType: e.queueType, tier: e.tier, rank: e.rank, leaguePoints: e.leaguePoints, wins: e.wins, losses: e.losses,
    }));
  });
}
