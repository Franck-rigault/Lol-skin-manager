import type { SettingsDTO, ValuationDTO } from '../../../shared/types.js';

export interface ValuationSkin {
  id: number;
  name: string;
  championName: string;
  rarity: string;
  priceRp: number;
  priceKind: 'rp' | 'special';
  availability: string;
  isPrestige: boolean;
  tileUrl: string | null;
}

export const DEFAULT_SETTINGS: SettingsDTO = {
  eurPerRp: 0.0095,
  resaleRatio: 0.35,
  markupEnabled: false,
  coefLegacy: 0.25,
  coefLimited: 0.5,
  coefPrestige: 1,
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Multiplicateur de valeur d'un skin. Sans majoration : 1.
 * Avec majoration : 1 + le plus grand coefficient applicable (legacy, rare/limité, prestige) —
 * les coefficients ne se cumulent pas, pour éviter de gonfler la valeur.
 */
export function skinMultiplier(
  skin: Pick<ValuationSkin, 'availability' | 'isPrestige'>,
  s: SettingsDTO,
): number {
  if (!s.markupEnabled) return 1;
  let coef = 0;
  if (skin.availability === 'Legacy') coef = Math.max(coef, s.coefLegacy);
  if (skin.availability === 'Rare' || skin.availability === 'Limited') coef = Math.max(coef, s.coefLimited);
  if (skin.isPrestige) coef = Math.max(coef, s.coefPrestige);
  return 1 + coef;
}

export function computeValuation(skins: ValuationSkin[], s: SettingsDTO): ValuationDTO {
  let totalRp = 0;
  let adjustedRp = 0;
  let unpriced = 0;
  const byRarity = new Map<string, { count: number; rp: number }>();
  const byChampion = new Map<string, { count: number; rp: number }>();

  for (const skin of skins) {
    if (skin.priceKind === 'special' || skin.priceRp <= 0) unpriced++;
    totalRp += skin.priceRp;
    adjustedRp += skin.priceRp * skinMultiplier(skin, s);
    const r = byRarity.get(skin.rarity) ?? { count: 0, rp: 0 };
    r.count++;
    r.rp += skin.priceRp;
    byRarity.set(skin.rarity, r);
    const c = byChampion.get(skin.championName) ?? { count: 0, rp: 0 };
    c.count++;
    c.rp += skin.priceRp;
    byChampion.set(skin.championName, c);
  }

  const adjustedEur = adjustedRp * s.eurPerRp;
  return {
    count: skins.length,
    totalRp,
    catalogEur: round2(totalRp * s.eurPerRp),
    adjustedEur: round2(adjustedEur),
    resaleEur: round2(adjustedEur * s.resaleRatio),
    unpricedCount: unpriced,
    byRarity: [...byRarity].map(([rarity, v]) => ({ rarity, ...v })).sort((a, b) => b.rp - a.rp),
    byChampion: [...byChampion]
      .map(([champion, v]) => ({ champion, ...v }))
      .sort((a, b) => b.rp - a.rp || a.champion.localeCompare(b.champion))
      .slice(0, 10),
    top: [...skins]
      .sort((a, b) => b.priceRp - a.priceRp || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map((k) => ({
        id: k.id, name: k.name, championName: k.championName, rarity: k.rarity,
        priceRp: k.priceRp, tileUrl: k.tileUrl,
      })),
  };
}
