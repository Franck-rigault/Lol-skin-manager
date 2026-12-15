import fs from 'node:fs/promises';
import path from 'node:path';
import type { Db } from '../db.js';
import { tx } from '../db.js';
import { config } from '../lib/config.js';

/**
 * Catalogue = deux sources :
 *  - Meraki Analytics : prix en RP, rareté, disponibilité, date de sortie (absents de Community Dragon) ;
 *  - Community Dragon (fr_fr) : noms français, univers, et URLs d'images (toutes valides, contrairement à celles de Meraki).
 */

/** Sous-ensemble du format Meraki Analytics (champions.json) utilisé ici. */
interface RawSkin {
  id: number;
  name: string;
  isBase?: boolean;
  availability?: string;
  cost?: number | string;
  rarity?: string;
  release?: string | null;
  set?: string[] | null;
  splashPath?: string | null;
  tilePath?: string | null;
  chromas?: unknown[] | null;
}
interface RawChampion {
  id: number;
  key: string;
  name: string;
  icon?: string;
  skins?: RawSkin[];
}

/** Données françaises de Community Dragon (fr_fr/v1). */
export interface FrData {
  skins: Record<string, {
    name?: string; tilePath?: string; splashPath?: string; skinLines?: { id: number }[] | null;
    isBase?: boolean; skinClassification?: string; rarity?: string; isLegacy?: boolean;
  }>;
  champions: { id: number; name: string; alias?: string; squarePortraitPath?: string }[];
  skinLines: { id: number; name: string }[];
}

export interface MappedChampion {
  id: number;
  key: string;
  name: string;
  iconUrl: string | null;
  tileUrl: string | null;
}
export interface MappedSkin {
  id: number;
  championId: number;
  name: string;
  rarity: string;
  priceRp: number;
  priceKind: 'rp' | 'special';
  availability: string;
  skinSet: string | null;
  releaseDate: string | null;
  isPrestige: boolean;
  splashUrl: string | null;
  tileUrl: string | null;
  chromaCount: number;
}

const MAX_PLAUSIBLE_RP = 10_000;
const CD_ROOT = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/';

/** Chemin interne du client (`/lol-game-data/assets/ASSETS/Characters/…`) → URL Community Dragon (minuscules). */
export function cdragonUrl(gamePath?: string | null): string | null {
  if (!gamePath) return null;
  return CD_ROOT + gamePath.replace('/lol-game-data/assets/', '').toLowerCase();
}

/** Normalise les URLs Meraki (http + /pbe/ → https + /latest/) — repli si Community Dragon est indisponible. */
export function normalizeAssetUrl(url?: string | null): string | null {
  if (!url) return null;
  return url.replace(/^http:/, 'https:').replace('/pbe/', '/latest/');
}

export function mapRarity(raw?: string): string {
  // Meraki : « Epic » ; Community Dragon : « kEpic » / « kNoRarity ».
  const r = raw?.replace(/^k(?=[A-Z])/, '');
  if (!r || r === 'NoRarity') return 'Standard';
  return r;
}

export function mapMerakiChampions(
  data: Record<string, RawChampion>,
  fr?: FrData,
): { champions: MappedChampion[]; skins: MappedSkin[] } {
  const frChamps = new Map((fr?.champions ?? []).map((c) => [c.id, c]));
  const frLines = new Map((fr?.skinLines ?? []).filter((l) => l.name).map((l) => [l.id, l.name]));
  const champions: MappedChampion[] = [];
  const skins: MappedSkin[] = [];

  for (const champ of Object.values(data)) {
    const frChamp = frChamps.get(champ.id);
    champions.push({
      id: champ.id,
      key: champ.key,
      name: frChamp?.name || champ.name,
      iconUrl: cdragonUrl(frChamp?.squarePortraitPath) ?? normalizeAssetUrl(champ.icon),
      // Le skin « de base » (id = champion × 1000) fournit la vignette large du champion.
      tileUrl: cdragonUrl(fr?.skins[String(champ.id * 1000)]?.tilePath),
    });

    for (const s of champ.skins ?? []) {
      if (s.isBase) continue; // skin par défaut : gratuit et toujours possédé
      const f = fr?.skins[String(s.id)];
      // Un prix > 10 000 RP est une valeur aberrante de la source (ex. Urfwick : 150 000) : traité comme hors boutique.
      const priceKnown = typeof s.cost === 'number' && s.cost <= MAX_PLAUSIBLE_RP;
      const lineId = f?.skinLines?.[0]?.id;
      skins.push({
        id: s.id,
        championId: champ.id,
        name: f?.name || s.name,
        rarity: mapRarity(s.rarity),
        priceRp: priceKnown ? (s.cost as number) : 0,
        priceKind: priceKnown ? 'rp' : 'special',
        availability: s.availability ?? 'Available',
        skinSet: (lineId !== undefined ? frLines.get(lineId) : undefined) ?? (s.set && s.set.length > 0 ? s.set[0] : null),
        releaseDate: s.release ?? null,
        isPrestige: /prestige/i.test(s.name), // nom anglais d'origine : « Prestige » est aussi le terme français, mais plus fiable ainsi
        splashUrl: cdragonUrl(f?.splashPath) ?? normalizeAssetUrl(s.splashPath),
        tileUrl: cdragonUrl(f?.tilePath) ?? normalizeAssetUrl(s.tilePath),
        chromaCount: s.chromas?.length ?? 0,
      });
    }
  }
  if (fr) supplementFromCdragon({ champions, skins }, fr, frLines);
  return { champions, skins };
}

/**
 * Meraki n'est plus mis à jour depuis mi-2025 : les skins (et champions) sortis depuis n'y figurent pas.
 * On les ajoute depuis Community Dragon, qui est à jour mais ne donne NI prix NI date de sortie :
 * ils sont donc « hors boutique / sans prix » (priceKind 'special') et sans date (releaseDate null), plutôt qu'avec des valeurs inventées.
 */
export function supplementFromCdragon(
  mapped: { champions: MappedChampion[]; skins: MappedSkin[] },
  fr: FrData,
  frLines: Map<number, string>,
): void {
  const haveSkin = new Set(mapped.skins.map((s) => s.id));
  const champs = new Set(mapped.champions.map((c) => c.id));
  const summary = new Map(fr.champions.map((c) => [c.id, c]));
  for (const [key, f] of Object.entries(fr.skins)) {
    const id = Number(key);
    if (!Number.isInteger(id) || haveSkin.has(id) || f.isBase || f.skinClassification !== 'kChampion' || !f.name) continue;
    const championId = Math.floor(id / 1000);
    if (championId >= 1000) continue; // modes de jeu annexes (ex. alias « Jade_… ») : pas des champions jouables
    if (!champs.has(championId)) {
      const c = summary.get(championId);
      if (!c?.alias) continue; // identifiant qui n'est pas un champion (ex. skins d'autres modes de jeu)
      mapped.champions.push({
        id: championId, key: c.alias, name: c.name, iconUrl: cdragonUrl(c.squarePortraitPath),
        tileUrl: cdragonUrl(fr.skins[String(championId * 1000)]?.tilePath),
      });
      champs.add(championId);
    }
    const lineId = f.skinLines?.[0]?.id;
    mapped.skins.push({
      id, championId, name: f.name, rarity: mapRarity(f.rarity), priceRp: 0, priceKind: 'special',
      availability: f.isLegacy ? 'Legacy' : 'Available',
      skinSet: (lineId !== undefined ? frLines.get(lineId) : undefined) ?? null,
      releaseDate: null, isPrestige: /prestige/i.test(f.name),
      splashUrl: cdragonUrl(f.splashPath), tileUrl: cdragonUrl(f.tilePath), chromaCount: 0,
    });
    haveSkin.add(id);
  }
}

/* ───── Téléchargement avec cache disque ───── */

async function loadJson<T>(url: string, file: string, force: boolean): Promise<T> {
  const target = path.join(config.dataDir, file);
  if (!force) {
    try {
      const stat = await fs.stat(target);
      if (Date.now() - stat.mtimeMs < config.merakiMaxAgeMs) return JSON.parse(await fs.readFile(target, 'utf8'));
    } catch {
      /* pas de cache */
    }
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = JSON.parse(text) as T; // valide avant d'écraser le cache
    await fs.mkdir(config.dataDir, { recursive: true });
    await fs.writeFile(target, text);
    return parsed;
  } catch (err) {
    // Réseau indisponible : retomber sur un cache périmé s'il existe.
    try {
      return JSON.parse(await fs.readFile(target, 'utf8'));
    } catch {
      throw new Error(`Téléchargement impossible (${file}) : ${(err as Error).message}`);
    }
  }
}

async function loadFrData(force: boolean): Promise<FrData | undefined> {
  try {
    const [skins, champions, skinLines] = await Promise.all([
      loadJson<FrData['skins']>(`${config.cdragonFrBase}skins.json`, 'cdragon-fr-skins.json', force),
      loadJson<FrData['champions']>(`${config.cdragonFrBase}champion-summary.json`, 'cdragon-fr-champions.json', force),
      loadJson<FrData['skinLines']>(`${config.cdragonFrBase}skinlines.json`, 'cdragon-fr-skinlines.json', force),
    ]);
    return { skins, champions, skinLines };
  } catch {
    return undefined; // on continue avec les données Meraki (noms anglais)
  }
}

export function upsertCatalog(db: Db, mapped: ReturnType<typeof mapMerakiChampions>): void {
  const champ = db.prepare(
    `INSERT INTO champions (id, key, name, icon_url, tile_url) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET key=excluded.key, name=excluded.name, icon_url=excluded.icon_url, tile_url=excluded.tile_url`,
  );
  const skin = db.prepare(
    `INSERT INTO skins (id, champion_id, name, rarity, price_rp, price_kind, availability, skin_set,
       release_date, is_prestige, splash_url, tile_url, chroma_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET champion_id=excluded.champion_id, name=excluded.name,
       rarity=excluded.rarity, price_rp=excluded.price_rp, price_kind=excluded.price_kind,
       availability=excluded.availability, skin_set=excluded.skin_set, release_date=excluded.release_date,
       is_prestige=excluded.is_prestige, splash_url=excluded.splash_url, tile_url=excluded.tile_url,
       chroma_count=excluded.chroma_count`,
  );
  tx(db, () => {
    for (const c of mapped.champions) champ.run(c.id, c.key, c.name, c.iconUrl, c.tileUrl);
    for (const s of mapped.skins) {
      skin.run(
        s.id, s.championId, s.name, s.rarity, s.priceRp, s.priceKind, s.availability, s.skinSet,
        s.releaseDate, s.isPrestige ? 1 : 0, s.splashUrl, s.tileUrl, s.chromaCount,
      );
    }
  });
}

export async function syncCatalog(db: Db, force = false): Promise<{ champions: number; skins: number; french: boolean }> {
  const [raw, fr] = await Promise.all([
    loadJson<Record<string, RawChampion>>(config.merakiUrl, 'meraki.json', force),
    loadFrData(force),
  ]);
  const mapped = mapMerakiChampions(raw, fr);
  upsertCatalog(db, mapped);
  return { champions: mapped.champions.length, skins: mapped.skins.length, french: !!fr };
}

export function catalogIsEmpty(db: Db): boolean {
  return (db.prepare('SELECT COUNT(*) AS n FROM skins').get() as { n: number }).n === 0;
}
