// Types partagés entre le serveur et le client.

export const REGIONS = [
  'euw', 'eune', 'na', 'kr', 'jp', 'br', 'lan', 'las', 'oce', 'tr', 'ru', 'me1', 'sg', 'ph', 'tw', 'th', 'vn',
] as const;
export type Region = (typeof REGIONS)[number];

export interface SkinDTO {
  id: number;
  championId: number;
  championName: string;
  championKey: string;
  name: string;
  /** Standard | Rare | Epic | Legendary | Ultimate | Mythic | Transcendent | Exalted */
  rarity: string;
  priceRp: number;
  /** 'rp' = prix catalogue connu, 'special' = hors boutique (Pass, événement…) */
  priceKind: 'rp' | 'special';
  /** Available | Legacy | Rare | Limited | Upcoming */
  availability: string;
  skinSet: string | null;
  releaseDate: string | null;
  isPrestige: boolean;
  splashUrl: string | null;
  tileUrl: string | null;
  chromaCount: number;
  owned: boolean;
  acquiredAt: string | null;
  wishlistPriority: number | null;
}

export interface SkinPage {
  total: number;
  items: SkinDTO[];
}

export interface FilterOptions {
  champions: { id: number; name: string }[];
  rarities: string[];
  availabilities: string[];
  sets: string[];
}

export interface AccountDTO {
  id: number;
  gameName: string;
  tagLine: string;
  region: Region;
  label: string | null;
  ownedCount: number;
}

export interface SettingsDTO {
  /** Prix d'un RP en euros (selon le pack acheté) */
  eurPerRp: number;
  /** Part de la valeur ajustée retenue pour la « valeur de revente » (0–1) */
  resaleRatio: number;
  /** Active les majorations pour skins rares */
  markupEnabled: boolean;
  coefLegacy: number;
  coefLimited: number;
  coefPrestige: number;
}

export interface ValuationDTO {
  count: number;
  totalRp: number;
  catalogEur: number;
  adjustedEur: number;
  resaleEur: number;
  unpricedCount: number;
  byRarity: { rarity: string; count: number; rp: number }[];
  byChampion: { champion: string; count: number; rp: number }[];
  top: { id: number; name: string; championName: string; rarity: string; priceRp: number; tileUrl: string | null }[];
}

export interface SnapshotDTO {
  day: string;
  totalRp: number;
  valueEur: number;
  resaleEur: number;
}

/* ───── Étape (b) : historique Riot ───── */

export interface MatchDTO {
  matchId: string;
  championId: number;
  championName: string;
  championKey: string;
  championIcon: string | null;
  /** Skin présumé : choix explicite, sinon l'unique skin possédé pour ce champion (Riot ne fournit pas le skin joué). */
  skinId: number | null;
  skinName: string | null;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  durationSec: number;
  items: number[];
  queueId: number | null;
  playedAt: string;
}

export interface StatsDTO {
  games: number;
  wins: number;
  winrate: number;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  kda: number;
  topChampions: { championId: number; championName: string; games: number; winrate: number }[];
  skinUsage: { skinId: number; skinName: string; championName: string; games: number; winrate: number }[];
  withSkin: { games: number; winrate: number };
  withoutSkin: { games: number; winrate: number };
}

export interface RankDTO {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface SyncResultDTO {
  fetched: number;
  cached: number;
  total: number;
}

/* ───── Étape (d) ───── */

export interface UnplayedDTO {
  /** Nombre de parties en cache analysées : sans elles, impossible de dire qu'un skin n'a jamais servi. */
  matchesAnalyzed: number;
  totalRp: number;
  items: { id: number; name: string; championName: string; rarity: string; priceRp: number; tileUrl: string | null; acquiredAt: string | null }[];
}

/* ───── Vue par champion ───── */

export interface ChampionDTO {
  id: number;
  key: string;
  name: string;
  iconUrl: string | null;
  tileUrl: string | null;
  skinCount: number;
  ownedCount: number;
  wishlistCount: number;
  /** Valeur catalogue des skins possédés pour ce champion, en RP. */
  ownedRp: number;
  opggUrl: string;
}
