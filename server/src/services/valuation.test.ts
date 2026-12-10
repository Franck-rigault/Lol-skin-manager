import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, computeValuation, skinMultiplier, type ValuationSkin } from './valuation.js';

const skin = (over: Partial<ValuationSkin>): ValuationSkin => ({
  id: 1, name: 'Skin', championName: 'Ahri', rarity: 'Epic', priceRp: 1350, priceKind: 'rp',
  availability: 'Available', isPrestige: false, tileUrl: null, ...over,
});

const settings = { ...DEFAULT_SETTINGS, eurPerRp: 0.01, resaleRatio: 0.5 };

describe('skinMultiplier', () => {
  it('vaut 1 sans majoration', () => {
    expect(skinMultiplier({ availability: 'Legacy', isPrestige: true }, settings)).toBe(1);
  });
  it('applique le plus grand coefficient, sans cumul', () => {
    const s = { ...settings, markupEnabled: true, coefLegacy: 0.25, coefLimited: 0.5, coefPrestige: 1 };
    expect(skinMultiplier({ availability: 'Available', isPrestige: false }, s)).toBe(1);
    expect(skinMultiplier({ availability: 'Legacy', isPrestige: false }, s)).toBe(1.25);
    expect(skinMultiplier({ availability: 'Limited', isPrestige: false }, s)).toBe(1.5);
    expect(skinMultiplier({ availability: 'Legacy', isPrestige: true }, s)).toBe(2);
  });
});

describe('computeValuation', () => {
  it('collection vide', () => {
    const v = computeValuation([], settings);
    expect(v).toMatchObject({ count: 0, totalRp: 0, catalogEur: 0, adjustedEur: 0, resaleEur: 0 });
  });

  it('somme les RP et convertit en euros', () => {
    const v = computeValuation([skin({ id: 1, priceRp: 1350 }), skin({ id: 2, priceRp: 975 })], settings);
    expect(v.totalRp).toBe(2325);
    expect(v.catalogEur).toBe(23.25);
    expect(v.adjustedEur).toBe(23.25);
    expect(v.resaleEur).toBe(11.63); // 23.25 × 0,5 arrondi
  });

  it('applique la majoration à la valeur ajustée et à la revente, pas au prix catalogue', () => {
    const s = { ...settings, markupEnabled: true, coefLegacy: 1 };
    const v = computeValuation([skin({ priceRp: 1000, availability: 'Legacy' })], s);
    expect(v.catalogEur).toBe(10);
    expect(v.adjustedEur).toBe(20);
    expect(v.resaleEur).toBe(10);
  });

  it('compte les skins sans prix catalogue sans les valoriser', () => {
    const v = computeValuation([skin({ priceRp: 0, priceKind: 'special' }), skin({ id: 2 })], settings);
    expect(v.unpricedCount).toBe(1);
    expect(v.totalRp).toBe(1350);
  });

  it('agrège par rareté et par champion, et trie le top 10', () => {
    const skins = [
      skin({ id: 1, championName: 'Ahri', rarity: 'Epic', priceRp: 1350 }),
      skin({ id: 2, championName: 'Ahri', rarity: 'Ultimate', priceRp: 3250 }),
      skin({ id: 3, championName: 'Zed', rarity: 'Epic', priceRp: 1350 }),
      ...Array.from({ length: 12 }, (_, i) => skin({ id: 10 + i, championName: `C${i}`, rarity: 'Standard', priceRp: 100 + i })),
    ];
    const v = computeValuation(skins, settings);
    expect(v.byRarity[0]).toEqual({ rarity: 'Ultimate', count: 1, rp: 3250 });
    expect(v.byChampion[0]).toEqual({ champion: 'Ahri', count: 2, rp: 4600 });
    expect(v.top).toHaveLength(10);
    expect(v.top[0].priceRp).toBe(3250);
  });
});
