import type { SettingsDTO, SnapshotDTO, ValuationDTO } from '../../../shared/types';
import { api, fmtEur, fmtRp, rarityLabel, useAsync } from '../lib';
import { Card, Empty, ErrorBox, RarityBadge, Spinner, StatCard } from '../components/Ui';
import { CountUp } from '../components/CountUp';
import { Donut, LineChart } from '../components/Charts';

const RARITY_HEX: Record<string, string> = {
  Standard: '#5b7399', Rare: '#38a1d6', Epic: '#2fb383', Legendary: '#d9534f', Ultimate: '#e0a82e',
  Mythic: '#c45bd6', Transcendent: '#8f6bf0', Exalted: '#2ec9d6',
};

export function ValuePage({ accountId, settings, version }: { accountId: number; settings: SettingsDTO; version: number }) {
  const { data: v, loading, error, reload } = useAsync(() => api<ValuationDTO>(`/accounts/${accountId}/valuation`), [accountId, version, settings]);

  const snaps = useAsync(() => api<SnapshotDTO[]>(`/accounts/${accountId}/snapshots`), [accountId, version, settings]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!v) return <Spinner />;
  if (v.count === 0) return <Empty>Ta collection est vide : marque des skins comme possédés dans l'onglet Collection, ou importe-les.</Empty>;

  const maxChamp = Math.max(...v.byChampion.map((r) => r.rp), 1);

  return (
    <div className="space-y-4">
      {loading && <p className="text-xs text-gold-500">Actualisation…</p>}
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard icon="collection" label="Skins possédés" value={<CountUp value={v.count} />} />
        <StatCard icon="sparkle" label="Total en RP" value={<CountUp value={v.totalRp} format={fmtRp} />} />
        <StatCard icon="value" label="Valeur d'achat (catalogue)" value={<CountUp value={v.catalogEur} format={fmtEur} />} accent />
        <StatCard icon="trophy" label={settings.markupEnabled ? 'Valeur ajustée (rares)' : 'Valeur ajustée'} value={<CountUp value={v.adjustedEur} format={fmtEur} />} />
        <StatCard icon="history" label="Revente estimée" value={<CountUp value={v.resaleEur} format={fmtEur} />} />
      </div>

      <p className="rounded border border-amber-700/60 bg-amber-950/30 p-3 text-sm text-amber-200">
        ⚠ Les skins ne sont pas revendables : la « revente estimée » est une valeur symbolique, calculée comme {Math.round(settings.resaleRatio * 100)} % de
        la valeur ajustée, au taux de {settings.eurPerRp} €/RP. {v.unpricedCount > 0 && `${v.unpricedCount} skin(s) hors boutique (Pass, événements…) ne sont pas valorisés.`}
      </p>

      <Card title="Évolution de la valeur">
        {snaps.data && snaps.data.length > 0 ? (
          <>
            <LineChart
              labels={snaps.data.map((s) => new Date(s.day).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }))}
              series={[
                { name: 'Valeur ajustée', color: '#c8aa6e', values: snaps.data.map((s) => s.valueEur) },
                { name: 'Revente estimée', color: '#0ac8b9', values: snaps.data.map((s) => s.resaleEur) },
              ]}
            />
            {snaps.data.length === 1 && <p className="mt-2 text-xs text-gold-500">Un point est enregistré par jour (à chaque changement de collection) : la courbe se dessine dès le 2e jour.</p>}
          </>
        ) : snaps.error ? <p className="text-sm text-red-300">⚠ {snaps.error}</p> : <Spinner />}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Répartition par rareté (valeur RP)">
          <Donut
            centerLabel="Total"
            centerValue={fmtRp(v.totalRp)}
            slices={v.byRarity.filter((r) => r.rp > 0).map((r) => ({ label: rarityLabel(r.rarity), value: r.rp, color: RARITY_HEX[r.rarity] ?? '#888', detail: `×${r.count}` }))}
          />
        </Card>
        <Card title="Top 10 champions (par valeur)">
          <Bars rows={v.byChampion.map((c) => ({ key: c.champion, label: c.champion, count: c.count, rp: c.rp }))} max={maxChamp} />
        </Card>
      </div>

      <Card title="Mes 10 skins les plus chers">
        <ol className="grid gap-2 sm:grid-cols-2">
          {v.top.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 rounded border border-night-700 p-2">
              <span className="w-5 text-right font-display text-gold-500">{i + 1}</span>
              {s.tileUrl && <img src={s.tileUrl} alt="" loading="lazy" className="h-10 w-16 rounded object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate text-xs text-gold-500">{s.championName}</p>
              </div>
              <div className="text-right">
                <RarityBadge rarity={s.rarity} />
                <p className="mt-0.5 text-xs tabular-nums">{fmtRp(s.priceRp)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function Bars({ rows, max }: { rows: { key: string; label: string; count: number; rp: number }[]; max: number }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="truncate">{r.label} <span className="text-gold-500">×{r.count}</span></span>
            <span className="tabular-nums">{fmtRp(r.rp)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded bg-night-700">
            <div className="h-full rounded bg-gold-500" style={{ width: `${(r.rp / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
