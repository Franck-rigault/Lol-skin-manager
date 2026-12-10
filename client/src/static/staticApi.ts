/**
 * Version « en ligne » (GitHub Pages) : pas de serveur, donc l'API est simulée dans le navigateur.
 * Le catalogue vient de catalog.json ; la collection, les souhaits et les réglages restent dans le localStorage
 * (propres à cet appareil). L'historique Riot n'existe pas ici (la clé API ne doit jamais être dans un site public).
 */
import { REGIONS, type AccountDTO, type ChampionDTO, type FilterOptions, type SettingsDTO, type SkinDTO, type SnapshotDTO } from '../../../shared/types';
import { DEFAULT_SETTINGS, computeValuation } from '../../../server/src/services/valuation';
import { parseCollectionText } from '../../../server/src/services/csv';

export const STATIC = import.meta.env.VITE_STATIC === '1';

interface Catalog { champions: Omit<ChampionDTO, 'skinCount' | 'ownedCount' | 'wishlistCount' | 'ownedRp' | 'opggUrl'>[]; skins: Omit<SkinDTO, 'owned' | 'acquiredAt' | 'wishlistPriority'>[] }
interface Store {
  nextId: number;
  accounts: { id: number; gameName: string; tagLine: string; region: string; label: string | null }[];
  owned: Record<number, Record<number, string | null>>;
  wishlist: Record<number, Record<number, number>>;
  snapshots: Record<number, Record<string, SnapshotDTO>>;
  settings: Partial<SettingsDTO>;
}

const KEY = 'lsm-static-v1';
const load = (): Store => {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch { /* données illisibles : on repart de zéro */ }
  return { nextId: 1, accounts: [], owned: {}, wishlist: {}, snapshots: {}, settings: {} };
};
let store = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(store));

let catalogP: Promise<Catalog> | null = null;
const catalog = () => (catalogP ??= fetch(`${import.meta.env.BASE_URL}catalog.json`).then((r) => {
  if (!r.ok) throw new Error('Catalogue introuvable');
  return r.json() as Promise<Catalog>;
}));

class HttpError extends Error {}
const fail = (msg: string): never => { throw new HttpError(msg); };

const settings = (): SettingsDTO => ({ ...DEFAULT_SETTINGS, ...store.settings });
const opggProfile = (a: { region: string; gameName: string; tagLine: string }) =>
  `https://www.op.gg/summoners/${a.region}/${encodeURIComponent(a.gameName)}-${encodeURIComponent(a.tagLine)}`;
const opggChamp = (key: string) => `https://www.op.gg/champions/${key.toLowerCase()}/build`;
const norm = (s: string) => s.toLowerCase();
const cmpText = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' });

function skinFor(cat: Catalog, s: Catalog['skins'][number], acc: number): SkinDTO {
  const acquired = store.owned[acc]?.[s.id];
  return { ...s, owned: acquired !== undefined, acquiredAt: acquired ?? null, wishlistPriority: store.wishlist[acc]?.[s.id] ?? null };
}

function valuation(cat: Catalog, acc: number) {
  const owned = store.owned[acc] ?? {};
  const skins = cat.skins.filter((s) => s.id in owned);
  return computeValuation(skins, settings());
}

function snapshot(cat: Catalog, acc: number) {
  const v = valuation(cat, acc);
  const day = new Date().toISOString().slice(0, 10);
  (store.snapshots[acc] ??= {})[day] = { day, totalRp: v.totalRp, valueEur: v.adjustedEur, resaleEur: v.resaleEur };
}

function applyBulk(cat: Catalog, acc: number, items: { skinId: number; acquiredAt?: string | null }[], mode: 'add' | 'replace') {
  const known = new Set(cat.skins.map((s) => s.id));
  const wanted = new Map<number, string | null>();
  for (const it of items) if (known.has(it.skinId) && !wanted.has(it.skinId)) wanted.set(it.skinId, it.acquiredAt ?? null);
  const today = new Date().toISOString().slice(0, 10);
  const owned = (store.owned[acc] ??= {});
  if (mode === 'replace') for (const id of Object.keys(owned).map(Number)) if (!wanted.has(id)) delete owned[id];
  for (const [id, date] of wanted) {
    owned[id] = date ?? owned[id] ?? today;
    delete store.wishlist[acc]?.[id];
  }
  snapshot(cat, acc);
  return { applied: wanted.size, ignored: items.length - wanted.size };
}

const accountDTO = (a: Store['accounts'][number]): AccountDTO & { opggUrl: string } => ({
  ...a, region: a.region as AccountDTO['region'], ownedCount: Object.keys(store.owned[a.id] ?? {}).length, opggUrl: opggProfile(a),
});

export function exportText(cat: Catalog, acc: number, format: 'csv' | 'json'): string {
  const rows = cat.skins.filter((s) => s.id in (store.owned[acc] ?? {}))
    .sort((a, b) => cmpText(a.championName, b.championName) || cmpText(a.name, b.name))
    .map((s) => skinFor(cat, s, acc));
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return ['id,champion,skin,rarity,priceRp,availability,acquiredAt',
    ...rows.map((s) => [s.id, esc(s.championName), esc(s.name), s.rarity, s.priceRp, s.availability, s.acquiredAt ?? ''].join(','))].join('\n');
}

/** Télécharge l'export (remplace les liens /api/.../export.* qui n'existent pas sans serveur). */
export async function downloadExport(acc: number, format: 'csv' | 'json') {
  const text = exportText(await catalog(), acc, format);
  const url = URL.createObjectURL(new Blob([text], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `skins.${format}`; a.click();
  URL.revokeObjectURL(url);
}

const NA = 'Indisponible dans la version en ligne (nécessite le serveur local et la clé Riot).';

export async function staticApi<T>(path: string, init?: { method?: string; json?: any }): Promise<T> {
  const cat = await catalog();
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = init?.json ?? {};
  const u = new URL(path, 'http://x');
  const q = u.searchParams;
  const parts = u.pathname.split('/').filter(Boolean);
  const num = (k: string, d = 0) => (q.has(k) ? Number(q.get(k)) : d);
  const acc = (i: number) => {
    const id = Number(parts[i]);
    if (!store.accounts.some((a) => a.id === id)) fail('Compte introuvable');
    return id;
  };
  const result = (): unknown => {
    const [r0, , r2, r3] = parts;

    if (r0 === 'accounts' && parts.length === 1) {
      if (method === 'POST') {
        const gameName = String(body.gameName ?? '').trim();
        const tagLine = String(body.tagLine ?? '').trim().replace(/^#/, '');
        if (!gameName || !tagLine) fail('Nom et tag requis');
        if (!(REGIONS as readonly string[]).includes(body.region)) fail('Région invalide');
        if (store.accounts.some((a) => norm(a.gameName) === norm(gameName) && norm(a.tagLine) === norm(tagLine) && a.region === body.region)) fail('Ce compte existe déjà');
        const a = { id: store.nextId++, gameName, tagLine, region: body.region, label: body.label ?? null };
        store.accounts.push(a);
        return accountDTO(a);
      }
      return store.accounts.map(accountDTO);
    }
    if (r0 === 'accounts' && r2 === 'owned' && method === 'PUT') {
      const id = acc(1), skinId = Number(r3);
      if (!cat.skins.some((s) => s.id === skinId)) fail('Skin introuvable');
      if (body.owned) { (store.owned[id] ??= {})[skinId] ??= body.acquiredAt ?? new Date().toISOString().slice(0, 10); delete store.wishlist[id]?.[skinId]; }
      else delete store.owned[id]?.[skinId];
      snapshot(cat, id);
      return { ok: true };
    }
    if (r0 === 'accounts' && r2 === 'owned' && r3 === 'bulk') {
      const id = acc(1);
      const items = [...(body.items ?? []), ...(body.skinIds ?? []).map((skinId: number) => ({ skinId }))];
      return applyBulk(cat, id, items, body.mode ?? 'add');
    }
    if (r0 === 'accounts' && r2 === 'import') {
      const id = acc(1);
      const { ids, unmatched } = parseCollectionText(String(body.text ?? ''), cat.skins.map((s) => ({ id: s.id, name: s.name, champion: s.championName })));
      return { ...applyBulk(cat, id, ids.map((skinId) => ({ skinId })), body.mode ?? 'add'), unmatched };
    }
    if (r0 === 'accounts' && r2 === 'wishlist') {
      const id = acc(1), skinId = Number(r3);
      if (method === 'DELETE') { delete store.wishlist[id]?.[skinId]; return undefined; }
      if (!cat.skins.some((s) => s.id === skinId)) fail('Skin introuvable');
      (store.wishlist[id] ??= {})[skinId] = body.priority ?? 2;
      return { ok: true };
    }
    if (r0 === 'accounts' && r2 === 'valuation') return valuation(cat, acc(1));
    if (r0 === 'accounts' && r2 === 'snapshots') { const id = acc(1); return Object.values(store.snapshots[id] ?? {}).sort((a, b) => a.day.localeCompare(b.day)); }
    if (r0 === 'accounts' && parts.length === 3 && ['matches', 'stats', 'unplayed', 'rank'].includes(r2)) return fail(NA);
    if (r0 === 'accounts' && r2 === 'matches') return fail(NA);
    if (r0 === 'meta' || r0 === 'sync') return fail(NA);

    if (r0 === 'settings') {
      if (method === 'PUT') { store.settings = { ...store.settings, ...body }; for (const a of store.accounts) snapshot(cat, a.id); }
      return settings();
    }

    if (r0 === 'champions') {
      const a = num('accountId');
      const owned = store.owned[a] ?? {}, wl = store.wishlist[a] ?? {};
      const needle = q.get('q') ? norm(q.get('q')!.trim()) : '';
      let list = cat.champions.map((c) => {
        const sk = cat.skins.filter((s) => s.championId === c.id);
        const mine = sk.filter((s) => s.id in owned);
        return {
          dto: { ...c, skinCount: sk.length, ownedCount: mine.length, ownedRp: mine.reduce((n, s) => n + s.priceRp, 0), wishlistCount: sk.filter((s) => s.id in wl).length, opggUrl: opggChamp(c.key) } as ChampionDTO,
          hit: !needle || norm(c.name).includes(needle) || sk.some((s) => norm(s.name).includes(needle)),
        };
      }).filter((x) => x.hit).map((x) => x.dto);
      if (q.get('owned') === 'yes') list = list.filter((c) => c.ownedCount > 0);
      if (q.get('owned') === 'no') list = list.filter((c) => c.ownedCount === 0);
      if (q.get('wishlist')) list = list.filter((c) => c.wishlistCount > 0);
      const sort = q.get('sort') ?? 'name';
      const byName = (x: ChampionDTO, y: ChampionDTO) => cmpText(x.name, y.name);
      list.sort(sort === 'owned' ? (x, y) => y.ownedCount - x.ownedCount || byName(x, y)
        : sort === 'value' ? (x, y) => y.ownedRp - x.ownedRp || byName(x, y)
        : sort === 'skins' ? (x, y) => y.skinCount - x.skinCount || byName(x, y) : byName);
      return list;
    }
    if (r0 === 'filters') {
      const uniq = (f: (s: Catalog['skins'][number]) => string | null) => [...new Set(cat.skins.map(f).filter((v): v is string => !!v))].sort(cmpText);
      return { champions: cat.champions.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => cmpText(a.name, b.name)), rarities: uniq((s) => s.rarity), availabilities: uniq((s) => s.availability), sets: uniq((s) => s.skinSet) } satisfies FilterOptions;
    }
    if (r0 === 'skins' && parts.length === 2) {
      const s = cat.skins.find((x) => x.id === Number(parts[1]));
      if (!s) fail('Skin introuvable');
      return { ...skinFor(cat, s!, num('accountId')), opggUrl: opggChamp(s!.championKey) };
    }
    if (r0 === 'skins') {
      const a = num('accountId');
      const needle = q.get('q') ? norm(q.get('q')!.trim()) : '';
      let items = cat.skins.map((s) => skinFor(cat, s, a)).filter((s) =>
        (!needle || norm(s.name).includes(needle) || norm(s.championName).includes(needle)) &&
        (!q.get('championId') || s.championId === num('championId')) &&
        (!q.get('rarity') || s.rarity === q.get('rarity')) &&
        (!q.get('availability') || s.availability === q.get('availability')) &&
        (!q.get('set') || s.skinSet === q.get('set')) &&
        (q.get('owned') !== 'yes' || s.owned) && (q.get('owned') !== 'no' || !s.owned) &&
        (!q.get('wishlist') || s.wishlistPriority !== null));
      const sort = q.get('sort') ?? 'champion', dir = q.get('dir') === 'desc' ? -1 : 1;
      const key = (s: SkinDTO): string | number | null => sort === 'name' ? s.name : sort === 'price' ? s.priceRp : sort === 'release' ? s.releaseDate : sort === 'acquired' ? s.acquiredAt : s.championName;
      items.sort((x, y) => {
        const a1 = key(x), b1 = key(y);
        const c = a1 === b1 ? 0 : a1 === null ? -1 : b1 === null ? 1 : typeof a1 === 'number' ? a1 - (b1 as number) : cmpText(a1, b1 as string);
        return (c || x.id - y.id) * dir;
      });
      const total = items.length;
      const off = num('offset'), lim = num('limit', 60);
      return { total, items: items.slice(off, off + lim) };
    }
    return fail(`Route inconnue : ${path}`);
  };
  try {
    const out = result() as T;
    if (method !== 'GET') save();
    return out;
  } catch (e) {
    if (method !== 'GET') save();
    throw e instanceof HttpError ? new Error(e.message) : e;
  }
}

export async function staticExport(acc: number, format: 'csv' | 'json') { return downloadExport(acc, format); }
