import { useCallback, useEffect, useState } from 'react';
import { STATIC, staticApi } from './static/staticApi';
import type { SkinDTO, SkinPage } from '../../shared/types';

export { STATIC };

/* ───────────── API ───────────── */

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  if (STATIC) return staticApi<T>(path, { method: rest.method, json });
  const res = await fetch(`/api${path}`, {
    ...rest,
    headers: json !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try {
      const body = await res.json();
      msg = body.error ?? msg;
    } catch {
      /* corps non JSON */
    }
    throw new Error(msg);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export interface AsyncState<T> {
  data: T | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/** Charge des données ; re-déclenché quand `deps` change. Ignore les réponses périmées. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    fn()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}

/* ───────────── Libellés et formats ───────────── */

export const RARITY_LABEL: Record<string, string> = {
  Standard: 'Standard',
  Rare: 'Rare',
  Epic: 'Épique',
  Legendary: 'Légendaire',
  Ultimate: 'Ultime',
  Mythic: 'Mythique',
  Transcendent: 'Transcendant',
  Exalted: 'Exalté',
};

export const RARITY_COLOR: Record<string, string> = {
  Standard: 'bg-night-600 text-gold-300',
  Rare: 'bg-sky-800 text-sky-100',
  Epic: 'bg-emerald-800 text-emerald-100',
  Legendary: 'bg-red-800 text-red-100',
  Ultimate: 'bg-amber-600 text-night-950',
  Mythic: 'bg-fuchsia-800 text-fuchsia-100',
  Transcendent: 'bg-violet-700 text-violet-100',
  Exalted: 'bg-cyan-700 text-cyan-50',
};

export const AVAILABILITY_LABEL: Record<string, string> = {
  Available: 'En boutique',
  Legacy: 'Legacy (retiré)',
  Rare: 'Rare',
  Limited: 'Limité',
  Upcoming: 'À venir',
};

export const rarityLabel = (r: string) => RARITY_LABEL[r] ?? r;
export const availabilityLabel = (a: string) => AVAILABILITY_LABEL[a] ?? a;

export const fmtRp = (n: number) => `${n.toLocaleString('fr-FR')} RP`;
export const fmtEur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
/** Le catalogue contient parfois une date factice « 0000-00-00 » (skins annoncés) : traitée comme absente. */
export const validDate = (d: string | null): d is string => !!d && /^(19|20)\d\d-\d\d-\d\d$/.test(d);
export const fmtDate = (d: string | null) => (validDate(d) ? new Date(d).toLocaleDateString('fr-FR') : '—');

/** Couleur d'accent par rareté (halo des cartes, graphiques). */
export const RARITY_HEX: Record<string, string> = {
  Standard: '#5b7399',
  Rare: '#38a1d6',
  Epic: '#2fb383',
  Legendary: '#d9534f',
  Ultimate: '#e0a82e',
  Mythic: '#c45bd6',
  Transcendent: '#8f6bf0',
  Exalted: '#2ec9d6',
};
/** Raretés qui méritent la bordure holographique animée. */
export const HOLO_RARITIES = new Set(['Mythic', 'Ultimate', 'Transcendent', 'Exalted']);

/** Tout le catalogue (avec l'état possédé / souhaité du compte), en pages de 200. */
export async function fetchAllSkins(accountId: number): Promise<SkinDTO[]> {
  const out: SkinDTO[] = [];
  for (let offset = 0; ; offset += 200) {
    const p = await api<SkinPage>(`/skins?accountId=${accountId}&limit=200&offset=${offset}&sort=release`);
    out.push(...p.items);
    if (p.items.length < 200 || out.length >= p.total) break;
  }
  return out;
}
