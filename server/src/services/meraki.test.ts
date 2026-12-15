import { describe, expect, it } from 'vitest';
import { cdragonUrl, mapMerakiChampions, mapRarity, normalizeAssetUrl, type FrData } from './meraki.js';
import { parseCollectionText } from './csv.js';

describe('mapping Meraki', () => {
  const data = {
    Ahri: {
      id: 103, key: 'Ahri', name: 'Ahri', icon: 'http://raw.communitydragon.org/pbe/x/ahri.png',
      skins: [
        { id: 103000, name: 'Ahri', isBase: true, cost: 'Special' },
        {
          id: 103001, name: 'Dynasty Ahri', cost: 975, rarity: 'NoRarity', availability: 'Available',
          release: '2011-12-14', set: ['Wonders'], splashPath: 'http://a/pbe/s.jpg', tilePath: 'http://a/pbe/t.jpg',
          chromas: [{}, {}],
        },
        { id: 103099, name: 'Prestige Ahri (Prestige Edition)', cost: 'Special', rarity: 'Mythic', availability: 'Limited' },
      ],
    },
  };

  it('ignore les skins de base et normalise les champs', () => {
    const { champions, skins } = mapMerakiChampions(data);
    expect(champions).toEqual([{ id: 103, key: 'Ahri', name: 'Ahri', iconUrl: 'https://raw.communitydragon.org/latest/x/ahri.png', tileUrl: null }]);
    expect(skins).toHaveLength(2);
    expect(skins[0]).toMatchObject({
      id: 103001, championId: 103, rarity: 'Standard', priceRp: 975, priceKind: 'rp',
      skinSet: 'Wonders', chromaCount: 2, isPrestige: false, tileUrl: 'https://a/latest/t.jpg',
    });
  });

  it('marque prix spéciaux et prestige', () => {
    const { skins } = mapMerakiChampions(data);
    expect(skins[1]).toMatchObject({ priceRp: 0, priceKind: 'special', isPrestige: true, rarity: 'Mythic' });
  });

  it('traite un prix aberrant (> 10 000 RP) comme hors boutique', () => {
    const { skins } = mapMerakiChampions({
      W: { id: 19, key: 'Warwick', name: 'Warwick', skins: [{ id: 19009, name: 'Urfwick', cost: 150000 }] },
    });
    expect(skins[0]).toMatchObject({ priceRp: 0, priceKind: 'special' });
  });

  it('mapRarity / normalizeAssetUrl', () => {
    expect(mapRarity('NoRarity')).toBe('Standard');
    expect(mapRarity(undefined)).toBe('Standard');
    expect(mapRarity('Epic')).toBe('Epic');
    expect(normalizeAssetUrl(null)).toBeNull();
  });
});

describe('données françaises (Community Dragon)', () => {
  const data = {
    Ahri: {
      id: 103, key: 'Ahri', name: 'Ahri', icon: 'http://old/ahri.png',
      skins: [
        { id: 103000, name: 'Ahri', isBase: true },
        { id: 103001, name: 'Dynasty', cost: 975, set: ['Wonders'], tilePath: 'http://old/pbe/cassee.jpg' },
        { id: 103099, name: 'Prestige Ahri', cost: 'Special' },
      ],
    },
  };
  const fr: FrData = {
    champions: [{ id: 103, name: 'Ahri (FR)', squarePortraitPath: '/lol-game-data/assets/v1/champion-icons/103.png' }],
    skinLines: [{ id: 0, name: '' }, { id: 99, name: 'Dynastie' }],
    skins: {
      '103000': { name: 'Ahri', tilePath: '/lol-game-data/assets/ASSETS/Characters/Ahri/Skins/Base/Images/ahri_splash_tile_0.jpg' },
      '103001': {
        name: 'Ahri dynastique', skinLines: [{ id: 99 }],
        tilePath: '/lol-game-data/assets/ASSETS/Characters/Ahri/Skins/Skin01/Images/ahri_splash_tile_1.jpg',
        splashPath: '/lol-game-data/assets/ASSETS/Characters/Ahri/Skins/Skin01/Images/ahri_splash_centered_1.jpg',
      },
    },
  };

  it('convertit les chemins du client en URLs Community Dragon (minuscules)', () => {
    expect(cdragonUrl('/lol-game-data/assets/ASSETS/Characters/Ahri/Skins/Skin01/Images/Ahri_Tile_1.jpg')).toBe(
      'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/characters/ahri/skins/skin01/images/ahri_tile_1.jpg',
    );
    expect(cdragonUrl(null)).toBeNull();
  });

  it('remplace noms, univers et images par les données françaises', () => {
    const { champions, skins } = mapMerakiChampions(data, fr);
    expect(champions[0]).toMatchObject({ name: 'Ahri (FR)', iconUrl: expect.stringContaining('/default/v1/champion-icons/103.png') });
    expect(champions[0].tileUrl).toContain('skins/base/images/ahri_splash_tile_0.jpg');
    expect(skins[0]).toMatchObject({ name: 'Ahri dynastique', skinSet: 'Dynastie', priceRp: 975 });
    expect(skins[0].tileUrl).toContain('/default/assets/characters/ahri/skins/skin01/images/ahri_splash_tile_1.jpg');
    expect(skins[0].splashUrl).toContain('ahri_splash_centered_1.jpg');
  });

  it('ajoute les skins et champions récents absents de Meraki, sans inventer prix ni date', () => {
    const fr2: FrData = {
      ...fr,
      champions: [...fr.champions, { id: 805, name: 'Locke', alias: 'Locke', squarePortraitPath: '/lol-game-data/assets/v1/champion-icons/805.png' }],
      skins: {
        ...fr.skins,
        '103077': { name: 'Ahri récente', rarity: 'kEpic', skinClassification: 'kChampion', isLegacy: false, tilePath: '/lol-game-data/assets/x/t.jpg' },
        '103098': { name: 'Ahri ancienne', rarity: 'kNoRarity', skinClassification: 'kChampion', isLegacy: true },
        '805001': { name: 'Locke de l\'Ouest', rarity: 'kLegendary', skinClassification: 'kChampion' },
        '60001301': { name: 'Annie Classic', rarity: 'kNoRarity', skinClassification: 'kChampion' },
        '103100': { name: 'Autre mode', skinClassification: 'kTFTMapSkin' },
      },
    };
    const { champions, skins } = mapMerakiChampions(data, fr2);
    expect(skins.find((s) => s.id === 103077)).toMatchObject({ name: 'Ahri récente', rarity: 'Epic', priceKind: 'special', priceRp: 0, releaseDate: null, availability: 'Available' });
    expect(skins.find((s) => s.id === 103098)).toMatchObject({ rarity: 'Standard', availability: 'Legacy' });
    expect(skins.find((s) => s.id === 805001)).toMatchObject({ championId: 805, rarity: 'Legendary' });
    expect(champions.find((c) => c.id === 805)).toMatchObject({ key: 'Locke', name: 'Locke' });
    expect(skins.some((s) => s.id === 60001301 || s.id === 103100)).toBe(false);
  });

  it('retombe sur les données Meraki pour un skin absent du fichier français', () => {
    const { skins } = mapMerakiChampions(data, fr);
    expect(skins[1]).toMatchObject({ name: 'Prestige Ahri', isPrestige: true, skinSet: null });
  });
});

describe('import texte / CSV', () => {
  const catalog = [
    { id: 103001, name: 'Dynasty', champion: 'Ahri' },
    { id: 238001, name: 'Mecha Zero', champion: 'Zed' },
  ];
  it('accepte ids, export CSV, et « Champion;Skin »', () => {
    const text = ['id,champion,skin', '103001,"Ahri","Dynasty"', '238001', 'zed;mecha zero', '999', 'Foo;Bar'].join('\n');
    const { ids, unmatched } = parseCollectionText(text, catalog);
    expect(ids).toEqual([103001, 238001, 238001]);
    expect(unmatched).toEqual(['999', 'Foo;Bar']);
  });
});
