import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { ChampionDTO, FilterOptions, SkinPage } from '../../../shared/types.js';
import { syncCatalog } from '../services/meraki.js';
import { SKIN_SELECT, rowToSkin, type SkinRow } from '../services/store.js';
import { opggChampionUrl } from '../services/opgg.js';

const SORTS: Record<string, string> = {
  name: 's.name COLLATE NOCASE',
  champion: 'c.name COLLATE NOCASE',
  price: 's.price_rp',
  release: 's.release_date',
  acquired: 'o.acquired_at',
};

const listQuery = z.object({
  accountId: z.coerce.number().int().default(0),
  q: z.string().trim().optional(),
  championId: z.coerce.number().int().optional(),
  rarity: z.string().optional(),
  availability: z.string().optional(),
  set: z.string().optional(),
  owned: z.enum(['yes', 'no']).optional(),
  wishlist: z.enum(['yes']).optional(),
  sort: z.enum(['name', 'champion', 'price', 'release', 'acquired']).default('champion'),
  dir: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(200).default(60),
  offset: z.coerce.number().int().min(0).default(0),
});

const CHAMPION_SORTS: Record<string, string> = {
  name: 'c.name COLLATE NOCASE ASC',
  owned: 'owned_count DESC, c.name COLLATE NOCASE ASC',
  value: 'owned_rp DESC, c.name COLLATE NOCASE ASC',
  skins: 'skin_count DESC, c.name COLLATE NOCASE ASC',
};

const championQuery = z.object({
  accountId: z.coerce.number().int().default(0),
  q: z.string().trim().optional(),
  owned: z.enum(['yes', 'no']).optional(),
  wishlist: z.enum(['yes']).optional(),
  sort: z.enum(['name', 'owned', 'value', 'skins']).default('name'),
});

export function catalogRoutes(app: FastifyInstance, db: Db) {
  app.post('/api/sync', async () => syncCatalog(db, true));

  /** Un champion = une carte : nombre de skins, possédés, valeur. Recherche par nom de champion OU de skin. */
  app.get('/api/champions', async (req): Promise<ChampionDTO[]> => {
    const p = championQuery.parse(req.query);
    const having: string[] = [];
    if (p.owned === 'yes') having.push('owned_count > 0');
    if (p.owned === 'no') having.push('owned_count = 0');
    if (p.wishlist) having.push('wishlist_count > 0');
    const args: (string | number)[] = [p.accountId, p.accountId];
    let where = '';
    if (p.q) {
      where = 'WHERE (c.name LIKE ? OR EXISTS (SELECT 1 FROM skins sk WHERE sk.champion_id = c.id AND sk.name LIKE ?))';
      args.push(`%${p.q}%`, `%${p.q}%`);
    }
    const rows = db
      .prepare(
        `SELECT c.id, c.key, c.name, c.icon_url, c.tile_url,
                COUNT(s.id) AS skin_count,
                COALESCE(SUM(o.skin_id IS NOT NULL), 0) AS owned_count,
                COALESCE(SUM(CASE WHEN o.skin_id IS NOT NULL THEN s.price_rp END), 0) AS owned_rp,
                COALESCE(SUM(w.skin_id IS NOT NULL), 0) AS wishlist_count
         FROM champions c
         LEFT JOIN skins s ON s.champion_id = c.id
         LEFT JOIN owned_skins o ON o.skin_id = s.id AND o.account_id = ?
         LEFT JOIN wishlist w ON w.skin_id = s.id AND w.account_id = ?
         ${where}
         GROUP BY c.id
         ${having.length ? 'HAVING ' + having.join(' AND ') : ''}
         ORDER BY ${CHAMPION_SORTS[p.sort]}`,
      )
      .all(...args) as Record<string, any>[];
    return rows.map((r) => ({
      id: r.id, key: r.key, name: r.name, iconUrl: r.icon_url, tileUrl: r.tile_url,
      skinCount: r.skin_count, ownedCount: r.owned_count, ownedRp: r.owned_rp, wishlistCount: r.wishlist_count,
      opggUrl: opggChampionUrl(r.key),
    }));
  });

  app.get('/api/filters', async (): Promise<FilterOptions> => {
    const col = (sql: string) => (db.prepare(sql).all() as { v: string }[]).map((r) => r.v);
    return {
      champions: db.prepare('SELECT id, name FROM champions ORDER BY name COLLATE NOCASE').all() as FilterOptions['champions'],
      rarities: col('SELECT DISTINCT rarity AS v FROM skins ORDER BY v'),
      availabilities: col('SELECT DISTINCT availability AS v FROM skins ORDER BY v'),
      sets: col("SELECT DISTINCT skin_set AS v FROM skins WHERE skin_set IS NOT NULL ORDER BY v COLLATE NOCASE"),
    };
  });

  app.get('/api/skins', async (req): Promise<SkinPage> => {
    const p = listQuery.parse(req.query);
    const where: string[] = [];
    const args: (string | number)[] = [];
    if (p.q) {
      where.push('(s.name LIKE ? OR c.name LIKE ?)');
      args.push(`%${p.q}%`, `%${p.q}%`);
    }
    if (p.championId) { where.push('s.champion_id = ?'); args.push(p.championId); }
    if (p.rarity) { where.push('s.rarity = ?'); args.push(p.rarity); }
    if (p.availability) { where.push('s.availability = ?'); args.push(p.availability); }
    if (p.set) { where.push('s.skin_set = ?'); args.push(p.set); }
    if (p.owned === 'yes') where.push('o.skin_id IS NOT NULL');
    if (p.owned === 'no') where.push('o.skin_id IS NULL');
    if (p.wishlist) where.push('w.skin_id IS NOT NULL');
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const order = `${SORTS[p.sort]} ${p.dir === 'desc' ? 'DESC' : 'ASC'}, s.id`;

    const base = [p.accountId, p.accountId, ...args];
    const total = (db.prepare(`SELECT COUNT(*) AS n FROM (${SKIN_SELECT} ${whereSql})`).get(...base) as { n: number }).n;
    const rows = db
      .prepare(`${SKIN_SELECT} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .all(...base, p.limit, p.offset) as unknown as SkinRow[];
    return { total, items: rows.map(rowToSkin) };
  });

  app.get('/api/skins/:id', async (req, reply) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const { accountId } = z.object({ accountId: z.coerce.number().int().default(0) }).parse(req.query);
    const row = db.prepare(`${SKIN_SELECT} WHERE s.id = ?`).get(accountId, accountId, id) as SkinRow | undefined;
    if (!row) return reply.code(404).send({ error: 'Skin introuvable' });
    return { ...rowToSkin(row), opggUrl: opggChampionUrl(row.champion_key) };
  });
}
