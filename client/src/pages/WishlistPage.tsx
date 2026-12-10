import type { SkinDTO, SkinPage } from '../../../shared/types';
import { api, fmtEur, fmtRp, useAsync } from '../lib';
import { Btn, Card, Empty, ErrorBox, RarityBadge, Spinner } from '../components/Ui';

const PRIO = { 1: 'Haute', 2: 'Normale', 3: 'Basse' } as const;

export function WishlistPage({ accountId, eurPerRp }: { accountId: number; eurPerRp: number }) {
  const { data, error, reload } = useAsync(
    () => api<SkinPage>(`/skins?accountId=${accountId}&wishlist=yes&limit=200&sort=price&dir=desc`),
    [accountId],
  );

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
      </Card>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-night-700 bg-night-900/80 p-2">
            {s.tileUrl && <img src={s.tileUrl} alt="" loading="lazy" className="h-12 w-20 rounded object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.name}</p>
              <p className="truncate text-xs text-gold-500">{s.championName}</p>
            </div>
            <RarityBadge rarity={s.rarity} />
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
