import type { SkinDTO, SkinPage } from '../../../shared/types';
import { useEffect, useState } from 'react';
import { api, availabilityLabel, fmtEur, fmtRp, useAsync } from '../lib';
import { Btn, Card, Empty, ErrorBox, RarityBadge, Spinner } from '../components/Ui';

const PRIO = { 1: 'Haute', 2: 'Normale', 3: 'Basse' } as const;

export function WishlistPage({ accountId, eurPerRp }: { accountId: number; eurPerRp: number }) {
  const { data, error, reload } = useAsync(
    () => api<SkinPage>(`/skins?accountId=${accountId}&wishlist=yes&limit=200&sort=price&dir=desc`),
    [accountId],
  );
  // Changements de disponibilité depuis ta dernière visite (ex. un skin retiré de la boutique, ou de retour).
  const [changes, setChanges] = useState<string[]>([]);
  useEffect(() => {
    if (!data) return;
    const key = `lsm-wish-av-${accountId}`;
    let prev: Record<number, string> = {};
    try { prev = JSON.parse(localStorage.getItem(key) ?? '{}'); } catch { /* rien de mémorisé */ }
    const list = data.items
      .filter((s) => prev[s.id] && prev[s.id] !== s.availability)
      .map((s) => `${s.name} : ${availabilityLabel(prev[s.id])} → ${availabilityLabel(s.availability)}`);
    setChanges(list);
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(data.items.map((s) => [s.id, s.availability]))));
  }, [data, accountId]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  if (data.items.length === 0) return <Empty>Ta liste de souhaits est vide. Clique sur ♡ sur un skin pour l'ajouter.</Empty>;

  const items = [...data.items].sort((a, b) => (a.wishlistPriority ?? 2) - (b.wishlistPriority ?? 2) || b.priceRp - a.priceRp);
  const totalRp = items.reduce((n, s) => n + s.priceRp, 0);

  const setPriority = async (s: SkinDTO, priority: number) => {
    await api(`/accounts/${accountId}/wishlist/${s.id}`, { method: 'PUT', json: { priority } });
    reload();
  };
  const remove = async (s: SkinDTO) => {
    await api(`/accounts/${accountId}/wishlist/${s.id}`, { method: 'DELETE' });
    reload();
  };

  return (
    <div className="space-y-4">
      <Card>
        <p>
          {items.length} skin{items.length > 1 ? 's' : ''} souhaité{items.length > 1 ? 's' : ''} — coût total :{' '}
          <strong className="text-gold-400">{fmtRp(totalRp)}</strong> ({fmtEur(totalRp * eurPerRp)})
        </p>
        <p className="mt-1 text-sm text-gold-500">
          {items.filter((s) => s.availability === 'Available').length} achetable{items.filter((s) => s.availability === 'Available').length > 1 ? 's' : ''} en boutique
          {items.some((s) => s.availability === 'Legacy' || s.availability === 'Limited') && <> · <span className="text-red-300">{items.filter((s) => s.availability === 'Legacy' || s.availability === 'Limited').length} indisponible(s) à l'achat</span></>}
        </p>
      </Card>
      {changes.length > 0 && (
        <Card icon="sparkle" title="Changements depuis ta dernière visite">
          <ul className="list-disc pl-5 text-sm">{changes.map((c) => <li key={c}>{c}</li>)}</ul>
        </Card>
      )}
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-night-700 bg-night-900/80 p-2">
            {s.tileUrl && <img src={s.tileUrl} alt="" loading="lazy" className="h-12 w-20 rounded object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.name}</p>
              <p className="truncate text-xs text-gold-500">{s.championName}</p>
            </div>
            <RarityBadge rarity={s.rarity} />
            <span className={`rounded px-1.5 py-0.5 text-[11px] ${s.availability === 'Available' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>{availabilityLabel(s.availability)}</span>
            <span className="w-24 text-right text-sm tabular-nums">{s.priceKind === 'rp' ? fmtRp(s.priceRp) : '—'}</span>
            <select value={s.wishlistPriority ?? 2} onChange={(e) => setPriority(s, Number(e.target.value))} aria-label={`Priorité de ${s.name}`}>
              {Object.entries(PRIO).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <Btn kind="danger" onClick={() => remove(s)}>Retirer</Btn>
          </li>
        ))}
      </ul>
    </div>
  );
}
