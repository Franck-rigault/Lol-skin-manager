import type { SkinDTO } from '../../shared/types';
import { buildSets } from './pages/SetsPage';

export interface Stats {
  owned: number; valueEur: number; champions: number; mythic: number; legendary: number; ultimate: number;
  transcendent: number; exalted: number; prestige: number; legacy: number; limited: number; rareAvail: number;
  maxOnChampion: number; completeChampions: number; completeSets: number;
}

export function computeStats(skins: SkinDTO[], eurPerRp: number): Stats {
  const mine = skins.filter((s) => s.owned);
  const rar = (r: string) => mine.filter((s) => s.rarity === r).length;
  const perChamp = new Map<number, number>();
  const totalChamp = new Map<number, number>();
  for (const s of skins) totalChamp.set(s.championId, (totalChamp.get(s.championId) ?? 0) + 1);
  for (const s of mine) perChamp.set(s.championId, (perChamp.get(s.championId) ?? 0) + 1);
  return {
    owned: mine.length,
    valueEur: mine.reduce((n, s) => n + s.priceRp, 0) * eurPerRp,
    champions: perChamp.size,
    mythic: rar('Mythic'), legendary: rar('Legendary'), ultimate: rar('Ultimate'), transcendent: rar('Transcendent'), exalted: rar('Exalted'),
    prestige: mine.filter((s) => s.isPrestige).length,
    legacy: mine.filter((s) => s.availability === 'Legacy').length,
    limited: mine.filter((s) => s.availability === 'Limited').length,
    rareAvail: mine.filter((s) => s.availability === 'Rare').length,
    maxOnChampion: Math.max(0, ...perChamp.values()),
    completeChampions: [...perChamp].filter(([id, n]) => n === totalChamp.get(id) && n >= 2).length,
    completeSets: buildSets(skins).filter((s) => s.owned === s.skins.length).length,
  };
}

export type Tier = 'bronze' | 'silver' | 'gold' | 'mythic';
export interface Badge { id: string; title: string; desc: string; tier: Tier; icon: string; value: (s: Stats) => number; goal: number }

const B = (id: string, title: string, desc: string, tier: Tier, icon: string, goal: number, value: (s: Stats) => number): Badge => ({ id, title, desc, tier, icon, value, goal });

export const BADGES: Badge[] = [
  B('own1', 'Premier skin', 'Posséder 1 skin', 'bronze', '✦', 1, (s) => s.owned),
  B('own10', 'Collectionneur', 'Posséder 10 skins', 'bronze', '◈', 10, (s) => s.owned),
  B('own25', 'Passionné', 'Posséder 25 skins', 'silver', '◈', 25, (s) => s.owned),
  B('own50', 'Archiviste', 'Posséder 50 skins', 'silver', '❖', 50, (s) => s.owned),
  B('own100', 'Maître collectionneur', 'Posséder 100 skins', 'gold', '❖', 100, (s) => s.owned),
  B('own250', 'Légende vivante', 'Posséder 250 skins', 'mythic', '♛', 250, (s) => s.owned),
  B('val50', 'Petit trésor', '50 € de valeur catalogue', 'bronze', '€', 50, (s) => s.valueEur),
  B('val150', 'Coffre bien rempli', '150 € de valeur catalogue', 'silver', '€', 150, (s) => s.valueEur),
  B('val500', 'Dragon sur son or', '500 € de valeur catalogue', 'gold', '€', 500, (s) => s.valueEur),
  B('val1000', 'Fortune de Piltover', '1 000 € de valeur catalogue', 'mythic', '€', 1000, (s) => s.valueEur),
  B('champ10', 'Curieux', 'Des skins sur 10 champions', 'bronze', '⚔', 10, (s) => s.champions),
  B('champ30', 'Touche-à-tout', 'Des skins sur 30 champions', 'silver', '⚔', 30, (s) => s.champions),
  B('champ60', 'Panthéon', 'Des skins sur 60 champions', 'gold', '⚔', 60, (s) => s.champions),
  B('fan5', 'Fan numéro un', '5 skins pour un même champion', 'silver', '♥', 5, (s) => s.maxOnChampion),
  B('fan10', 'Main inconditionnel', '10 skins pour un même champion', 'gold', '♥', 10, (s) => s.maxOnChampion),
  B('champfull1', 'Champion complet', 'Tous les skins d\'un champion', 'gold', '✔', 1, (s) => s.completeChampions),
  B('champfull5', 'Complétiste', 'Tous les skins de 5 champions', 'mythic', '✔', 5, (s) => s.completeChampions),
  B('set1', 'Thème complet', 'Finir une ligne de skins', 'silver', '❂', 1, (s) => s.completeSets),
  B('set5', 'Maître des thèmes', 'Finir 5 lignes de skins', 'gold', '❂', 5, (s) => s.completeSets),
  B('leg5', 'Légendaire', '5 skins Légendaires', 'silver', '★', 5, (s) => s.legendary),
  B('myth1', 'Éclat mythique', '1 skin Mythique', 'gold', '✺', 1, (s) => s.mythic),
  B('myth5', 'Prisme', '5 skins Mythiques', 'mythic', '✺', 5, (s) => s.mythic),
  B('ult1', 'Ultime', '1 skin Ultime', 'gold', '⚡', 1, (s) => s.ultimate),
  B('trans1', 'Transcendant', '1 skin Transcendant', 'mythic', '☄', 1, (s) => s.transcendent),
  B('exalt1', 'Exalté', '1 skin Exalté', 'mythic', '☼', 1, (s) => s.exalted),
  B('prest1', 'Prestige', '1 skin Prestige', 'gold', '♔', 1, (s) => s.prestige),
  B('legacy3', 'Gardien du passé', '3 skins retirés de la boutique', 'silver', '⌛', 3, (s) => s.legacy),
  B('legacy10', 'Mémoire vive', '10 skins retirés de la boutique', 'gold', '⌛', 10, (s) => s.legacy),
  B('legacy25', 'Conservateur', '25 skins retirés de la boutique', 'mythic', '⌛', 25, (s) => s.legacy),
  B('rare1', 'Pièce rare', '1 skin à disponibilité rare', 'silver', '◆', 1, (s) => s.rareAvail),
  B('limited1', 'Édition limitée', '1 skin à disponibilité limitée', 'silver', '⏳', 1, (s) => s.limited),
];

export const unlocked = (b: Badge, s: Stats) => b.value(s) >= b.goal;
