import type { UnplayedDTO } from '../../../shared/types';
import { api, fmtDate, fmtEur, fmtRp, useAsync } from '../lib';
import { Card, Empty, ErrorBox, RarityBadge, Spinner } from '../components/Ui';

export function UnplayedPage({ accountId, eurPerRp, version }: { accountId: number; eurPerRp: number; version: number }) {
  const { data, error, reload } = useAsync(() => api<UnplayedDTO>(`/accounts/${accountId}/unplayed`), [accountId, version]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  if (data.matchesAnalyzed === 0) {
    return <Empty>Aucune partie en cache : synchronise ton historique (onglet Historique) pour savoir quels skins n'ont jamais servi.</Empty>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <p>
          <strong className="text-gold-400">{data.items.length}</strong> skin{data.items.length > 1 ? 's' : ''} possédé{data.items.length > 1 ? 's' : ''} sur un champion
          absent de tes {data.matchesAnalyzed} dernières parties — soit{' '}
          <strong className="text-gold-400">{fmtRp(data.totalRp)}</strong> ({fmtEur(data.totalRp * eurPerRp)}) d'argent dormant.
        </p>
        <p className="mt-2 text-xs text-gold-500">
          Basé uniquement sur les parties synchronisées : un champion absent a pu être joué plus tôt. Plus ton historique en cache est long, plus la liste est fiable.
        </p>
      </Card>

      {data.items.length === 0 ? (
        <Empty>Tous tes skins correspondent à un champion que tu as joué récemment. 🎉</Empty>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-lg border border-night-700 bg-night-900/80 p-2">
              {s.tileUrl && <img src={s.tileUrl} alt="" loading="lazy" className="h-14 w-24 shrink-0 rounded object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate text-xs text-gold-500">{s.championName} · acquis {fmtDate(s.acquiredAt)}</p>
              </div>
              <div className="text-right">
                <RarityBadge rarity={s.rarity} />
                <p className="mt-0.5 text-xs tabular-nums">{s.priceRp > 0 ? fmtRp(s.priceRp) : '—'}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
