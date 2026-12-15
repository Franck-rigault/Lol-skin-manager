import type { SkinDTO } from '../../shared/types';
import { availabilityLabel, rarityLabel } from './lib';

export type ExportScope = 'owned' | 'missing' | 'wishlist' | 'all';

/** CSV prêt pour Excel en français : séparateur « ; », BOM UTF-8, décimales avec virgule. */
export function buildCsv(skins: SkinDTO[], scope: ExportScope, eurPerRp: number): string {
  const rows = skins
    .filter((s) => (scope === 'owned' ? s.owned : scope === 'missing' ? !s.owned : scope === 'wishlist' ? s.wishlistPriority !== null : true))
    .sort((a, b) => a.championName.localeCompare(b.championName, 'fr') || (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || a.id - b.id);
  const esc = (v: string | number | null) => {
    const t = v === null ? '' : String(v);
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const eur = (rp: number) => (rp * eurPerRp).toFixed(2).replace('.', ',');
  const head = ['Champion', 'Skin', 'Rareté', 'Prix (RP)', 'Prix (€)', 'Disponibilité', 'Ligne', 'Date de sortie', 'Possédé', 'Acquis le', 'Souhait (priorité)'];
  const lines = rows.map((s) => [
    s.championName, s.name, rarityLabel(s.rarity), s.priceKind === 'rp' ? s.priceRp : '', s.priceKind === 'rp' ? eur(s.priceRp) : '',
    availabilityLabel(s.availability), s.skinSet, s.releaseDate, s.owned ? 'oui' : 'non', s.acquiredAt, s.wishlistPriority,
  ].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
