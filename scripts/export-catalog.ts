// Exporte le catalogue (champions + skins) de la base locale vers client/public/catalog.json,
// pour la version « en ligne » (GitHub Pages) qui n'a pas de serveur.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const db = new DatabaseSync(process.env.CATALOG_DB ?? path.join(root, 'server/data/app.db'), { readOnly: true });
const champions = db.prepare('SELECT id, key, name, icon_url AS iconUrl, tile_url AS tileUrl FROM champions ORDER BY id').all();
const skins = (db.prepare(
  `SELECT s.id, s.champion_id AS championId, c.name AS championName, c.key AS championKey, s.name, s.rarity,
          s.price_rp AS priceRp, s.price_kind AS priceKind, s.availability, s.skin_set AS skinSet,
          s.release_date AS releaseDate, s.is_prestige AS isPrestige, s.splash_url AS splashUrl,
          s.tile_url AS tileUrl, s.chroma_count AS chromaCount
   FROM skins s JOIN champions c ON c.id = s.champion_id ORDER BY s.id`,
).all() as Record<string, unknown>[]).map((s) => ({ ...s, isPrestige: !!s.isPrestige }));
const out = process.env.CATALOG_OUT ?? path.join(root, 'client/public/catalog.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), champions, skins }));
console.log(`catalog.json : ${champions.length} champions, ${skins.length} skins (${(fs.statSync(out).size / 1024).toFixed(0)} Ko)`);
