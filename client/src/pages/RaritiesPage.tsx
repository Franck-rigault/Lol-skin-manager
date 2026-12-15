import { useMemo, useState } from 'react';
import { Card, Empty, ErrorBox, RarityBadge, SafeImg, Spinner, StatCard } from '../components/Ui';
import { availabilityLabel, fetchAllSkins, fmtDate, useAsync } from '../lib';

const KINDS = ['Legacy', 'Limited', 'Rare'] as const;
const COLOR: Record<string, string> = { Legacy: 'bg-amber-700 text-amber-50', Limited: 'bg-rose-800 text-rose-50', Rare: 'bg-indigo-700 text-indigo-50' };

export function RaritiesPage({ accountId, version }: { accountId: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [kind, setKind] = useState('');
  const [own, setOwn] = useState<'all' | 'yes' | 'no'>('all');
  const [q, setQ] = useState('');

  const special = useMemo(() => (data ?? []).filter((s) => (KINDS as readonly string[]).includes(s.availability)), [data]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return special.filter((s) => (!kind || s.availability === kind) && (own === 'all' || (own === 'yes') === s.owned) && (!n || s.name.toLowerCase().includes(n) || s.championName.toLowerCase().includes(n)))
      .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || a.id - b.id);
  }, [special, kind, own, q]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const count = (k: string) => ({ own: special.filter((s) => s.availability === k && s.owned).length, all: special.filter((s) => s.availability === k).length });

  return (
    <div className="space-y-4">
      <div className="stagger grid grid-cols-3 gap-3">
        {KINDS.map((k) => { const c = count(k); return <StatCard key={k} icon="sparkle" label={availabilityLabel(k)} value={`${c.own} / ${c.all}`} sub="possédés / existants" />; })}
      </div>
      <Card>
        <p className="mb-3 text-sm text-gold-500">Skins qui ne sont plus (ou plus normalement) achetables en boutique : ceux que tu possèdes sont irremplaçables.</p>
        <div className="flex flex-wrap gap-2">
          <input className="min-w-48 flex-1" placeholder="Chercher…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Recherche" />
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">Legacy + limités + rares</option>{KINDS.map((k) => <option key={k} value={k}>{availabilityLabel(k)}</option>)}</select>
          <select value={own} onChange={(e) => setOwn(e.target.value as typeof own)} aria-label="Possession"><option value="all">Tous</option><option value="yes">Possédés</option><option value="no">Manquants</option></select>
        </div>
      </Card>
      {list.length === 0 ? <Empty>Aucun skin ne correspond.</Empty> : (
        <p className="text-sm text-gold-500">{list.length} skin{list.length > 1 ? 's' : ''}{list.length > 150 ? ' (150 premiers affichés)' : ''}</p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {list.slice(0, 150).map((s) => (
          <div key={s.id} className={`glass overflow-hidden rounded-xl ${s.owned ? 'ring-1 ring-gold-500/60' : 'opacity-60'}`}>
            <div className="relative">
              <SafeImg src={s.tileUrl} alt={s.name} className="h-24 w-full object-cover" />
              <span className={`absolute left-1 top-1 rounded px-1.5 text-[10px] font-bold uppercase ${COLOR[s.availability]}`}>{availabilityLabel(s.availability)}</span>
              {s.owned && <span className="absolute right-1 top-1 rounded bg-hex-500 px-1.5 text-[10px] font-bold text-night-950">✓</span>}
            </div>
            <div className="space-y-1 p-2"><p className="truncate text-xs">{s.name}</p><div className="flex items-center justify-between gap-1"><RarityBadge rarity={s.rarity} /><span className="text-[10px] text-gold-500">{fmtDate(s.releaseDate)}</span></div></div>
          </div>
        ))}
      </div>
    </div>
  );
}
