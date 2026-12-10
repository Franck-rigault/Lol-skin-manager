import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tx, type Db } from '../db.js';
import { REGIONS, type AccountDTO, type SettingsDTO, type SnapshotDTO } from '../../../shared/types.js';
import { SKIN_SELECT, getSettings, recordSnapshot, rowToSkin, saveSettings, valuationFor, type SkinRow } from '../services/store.js';
import { opggProfileUrl } from '../services/opgg.js';
import { parseCollectionText } from '../services/csv.js';

const idParam = z.object({ id: z.coerce.number().int() });

export function accountRoutes(app: FastifyInstance, db: Db) {
  const accountExists = (id: number) => !!db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(id);

  /* ───── Comptes ───── */
  const listAccounts = (): AccountDTO[] =>
    (
      db
        .prepare(
          `SELECT a.id, a.game_name, a.tag_line, a.region, a.label,
                  (SELECT COUNT(*) FROM owned_skins o WHERE o.account_id = a.id) AS owned_count
           FROM accounts a ORDER BY a.id`,
        )
        .all() as Record<string, any>[]
    ).map((r) => ({
      id: r.id, gameName: r.game_name, tagLine: r.tag_line, region: r.region, label: r.label,
      ownedCount: r.owned_count,
    }));

  app.get('/api/accounts', async () => listAccounts().map((a) => ({ ...a, opggUrl: opggProfileUrl(a.region, a.gameName, a.tagLine) })));

  app.post('/api/accounts', async (req, reply) => {
    const body = z
      .object({
        gameName: z.string().trim().min(1).max(32),
        tagLine: z.string().trim().min(1).max(10).transform((t) => t.replace(/^#/, '')),
        region: z.enum(REGIONS),
        label: z.string().trim().max(40).nullish(),
      })
      .parse(req.body);
    try {
      const info = db
        .prepare('INSERT INTO accounts (game_name, tag_line, region, label) VALUES (?, ?, ?, ?)')
        .run(body.gameName, body.tagLine, body.region, body.label ?? null);
      return reply.code(201).send(listAccounts().find((a) => a.id === Number(info.lastInsertRowid)));
    } catch (e) {
      if (String(e).includes('UNIQUE')) return reply.code(409).send({ error: 'Ce compte existe déjà' });
      throw e;
    }
  });

  app.delete('/api/accounts/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    return reply.code(204).send();
  });

  /* ───── Collection ───── */
  app.put('/api/accounts/:id/owned/:skinId', async (req, reply) => {
    const { id, skinId } = idParam.extend({ skinId: z.coerce.number().int() }).parse(req.params);
    const { owned, acquiredAt } = z
      .object({ owned: z.boolean(), acquiredAt: z.string().nullish() })
      .parse(req.body);
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    if (!db.prepare('SELECT 1 FROM skins WHERE id = ?').get(skinId)) return reply.code(404).send({ error: 'Skin introuvable' });
    if (owned) {
      db.prepare(
        `INSERT INTO owned_skins (account_id, skin_id, acquired_at, source) VALUES (?, ?, ?, 'manual')
         ON CONFLICT(account_id, skin_id) DO UPDATE SET acquired_at = COALESCE(excluded.acquired_at, acquired_at)`,
      ).run(id, skinId, acquiredAt ?? null);
      db.prepare('DELETE FROM wishlist WHERE account_id = ? AND skin_id = ?').run(id, skinId); // acquis : plus à souhaiter
    } else {
      db.prepare('DELETE FROM owned_skins WHERE account_id = ? AND skin_id = ?').run(id, skinId);
    }
    recordSnapshot(db, id);
    return { ok: true };
  });

  /** Remplace ou complète la collection (utilisé par l'import CSV et, à l'étape (c), par le script LCU). */
  app.post('/api/accounts/:id/owned/bulk', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const body = z
      .object({
        skinIds: z.array(z.number().int()).max(5000).optional(),
        /** Avec date d'acquisition (fournie par le client LoL). */
        items: z.array(z.object({ skinId: z.number().int(), acquiredAt: z.string().nullish() })).max(5000).optional(),
        mode: z.enum(['add', 'replace']).default('add'),
        source: z.enum(['manual', 'csv', 'lcu']).default('manual'),
      })
      .parse(req.body);
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    const items = [...(body.items ?? []), ...(body.skinIds ?? []).map((skinId) => ({ skinId }))];
    return applyBulk(id, items, body.mode, body.source);
  });

  /**
   * Ajoute des skins ; en mode « replace », retire ceux qui ne sont plus dans la liste.
   * Les dates d'acquisition déjà connues sont conservées quand la liste n'en fournit pas.
   */
  function applyBulk(accountId: number, items: { skinId: number; acquiredAt?: string | null }[], mode: 'add' | 'replace', source: string) {
    const known = new Set((db.prepare('SELECT id FROM skins').all() as { id: number }[]).map((r) => r.id));
    const wanted = new Map<number, string | null>();
    for (const it of items) if (known.has(it.skinId) && !wanted.has(it.skinId)) wanted.set(it.skinId, it.acquiredAt ?? null);
    const today = new Date().toISOString().slice(0, 10);

    tx(db, () => {
      if (mode === 'replace') {
        const existing = db.prepare('SELECT skin_id FROM owned_skins WHERE account_id = ?').all(accountId) as { skin_id: number }[];
        const del = db.prepare('DELETE FROM owned_skins WHERE account_id = ? AND skin_id = ?');
        for (const e of existing) if (!wanted.has(e.skin_id)) del.run(accountId, e.skin_id);
      }
      const upsert = db.prepare(
        `INSERT INTO owned_skins (account_id, skin_id, acquired_at, source) VALUES (?, ?, ?, ?)
         ON CONFLICT(account_id, skin_id) DO UPDATE SET acquired_at = COALESCE(?, acquired_at)`,
      );
      const rm = db.prepare('DELETE FROM wishlist WHERE account_id = ? AND skin_id = ?');
      for (const [skinId, date] of wanted) {
        upsert.run(accountId, skinId, date ?? today, source, date);
        rm.run(accountId, skinId);
      }
    });
    recordSnapshot(db, accountId);
    return { applied: wanted.size, ignored: items.length - wanted.size };
  }

  /** Import CSV / texte : un skin par ligne (id numérique, ou « Champion;Nom du skin »). */
  app.post('/api/accounts/:id/import', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const body = z.object({ text: z.string().max(2_000_000), mode: z.enum(['add', 'replace']).default('add') }).parse(req.body);
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    const rows = db
      .prepare('SELECT s.id, s.name, c.name AS champion FROM skins s JOIN champions c ON c.id = s.champion_id')
      .all() as { id: number; name: string; champion: string }[];
    const { ids, unmatched } = parseCollectionText(body.text, rows);
    const res = applyBulk(id, ids.map((skinId) => ({ skinId })), body.mode, 'csv');
    return { ...res, unmatched };
  });

  /* ───── Liste de souhaits ───── */
  app.put('/api/accounts/:id/wishlist/:skinId', async (req, reply) => {
    const { id, skinId } = idParam.extend({ skinId: z.coerce.number().int() }).parse(req.params);
    const { priority, note } = z
      .object({ priority: z.number().int().min(1).max(3).default(2), note: z.string().max(200).nullish() })
      .parse(req.body ?? {});
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    if (!db.prepare('SELECT 1 FROM skins WHERE id = ?').get(skinId)) return reply.code(404).send({ error: 'Skin introuvable' });
    db.prepare(
      `INSERT INTO wishlist (account_id, skin_id, priority, note) VALUES (?, ?, ?, ?)
       ON CONFLICT(account_id, skin_id) DO UPDATE SET priority=excluded.priority, note=excluded.note`,
    ).run(id, skinId, priority, note ?? null);
    return { ok: true };
  });

  app.delete('/api/accounts/:id/wishlist/:skinId', async (req, reply) => {
    const { id, skinId } = idParam.extend({ skinId: z.coerce.number().int() }).parse(req.params);
    db.prepare('DELETE FROM wishlist WHERE account_id = ? AND skin_id = ?').run(id, skinId);
    return reply.code(204).send();
  });

  /* ───── Valeur ───── */
  app.get('/api/accounts/:id/valuation', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    return valuationFor(db, id);
  });

  app.get('/api/accounts/:id/snapshots', async (req): Promise<SnapshotDTO[]> => {
    const { id } = idParam.parse(req.params);
    return (
      db.prepare('SELECT day, total_rp, value_eur, resale_eur FROM value_snapshots WHERE account_id = ? ORDER BY day').all(id) as Record<string, any>[]
    ).map((r) => ({ day: r.day, totalRp: r.total_rp, valueEur: r.value_eur, resaleEur: r.resale_eur }));
  });

  /* ───── Export ───── */
  app.get('/api/accounts/:id/export.:format', async (req, reply) => {
    const { id, format } = idParam.extend({ format: z.enum(['json', 'csv']) }).parse(req.params);
    if (!accountExists(id)) return reply.code(404).send({ error: 'Compte introuvable' });
    const rows = (db
      .prepare(`${SKIN_SELECT} WHERE o.skin_id IS NOT NULL ORDER BY c.name COLLATE NOCASE, s.name COLLATE NOCASE`)
      .all(id, id) as unknown as SkinRow[]).map(rowToSkin);
    if (format === 'json') {
      reply.header('Content-Disposition', 'attachment; filename="skins.json"');
      return rows;
    }
    const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = 'id,champion,skin,rarity,priceRp,availability,acquiredAt';
    const lines = rows.map((s) => [s.id, esc(s.championName), esc(s.name), s.rarity, s.priceRp, s.availability, s.acquiredAt ?? ''].join(','));
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="skins.csv"');
    return [head, ...lines].join('\n');
  });

  /* ───── Réglages ───── */
  app.get('/api/settings', async () => getSettings(db));
  app.put('/api/settings', async (req) => {
    const patch = z
      .object({
        eurPerRp: z.number().positive().max(1),
        resaleRatio: z.number().min(0).max(1),
        markupEnabled: z.boolean(),
        coefLegacy: z.number().min(0).max(10),
        coefLimited: z.number().min(0).max(10),
        coefPrestige: z.number().min(0).max(10),
      } satisfies Record<keyof SettingsDTO, z.ZodTypeAny>)
      .partial()
      .parse(req.body);
    const saved = saveSettings(db, patch);
    for (const a of listAccounts()) recordSnapshot(db, a.id);
    return saved;
  });
}
