import { useMemo, useState } from 'react';
import { DEFAULT_SETTINGS } from '../../../server/src/services/valuation';
import { BADGES, computeStats, unlocked } from '../badges';
import { Background } from '../components/Background';
import { Logo } from '../components/Logo';
import { Btn, Card, Empty, ErrorBox, RarityBadge, SafeImg, Spinner, StatCard } from '../components/Ui';
import { fetchAllSkins, fmtEur, rarityLabel, useAsync } from '../lib';
import type { ViewData } from '../transfer';

/** Consultation d'une collection partagée : lecture seule, rien n'est écrit dans ce navigateur. */
export function ViewerPage({ view }: { view: ViewData }) {
  const { data, error, reload } = useAsync(async () => {
    const mine = new Set(view.s);
    return (await fetchAllSkins(0)).map((s) => ({ ...s, owned: mine.has(s.id) }));
  }, []);
  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState('');

  const stats = useMemo(() => (data ? computeStats(data, DEFAULT_SETTINGS.eurPerRp) : null), [data]);
  const badges = useMemo(() => (stats ? BADGES.filter((b) => unlocked(b, stats)).length : 0), [stats]);
  const groups = useMemo(() => {
    const n = q.trim().toLowerCase();
    const by = new Map<string, NonNullable<typeof data>>();
    for (const s of data ?? []) {
      if (!s.owned || (rarity && s.rarity !== rarity) || (n && !s.name.toLowerCase().includes(n) && !s.championName.toLowerCase().includes(n))) continue;
      (by.get(s.championName) ?? by.set(s.championName, []).get(s.championName)!).push(s);
    }
    return [...by].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }, [data, q, rarity]);
  const rarities = useMemo(() => [...new Set((data ?? []).filter((s) => s.owned).map((s) => s.rarity))], [data]);

  return (
    <>
      <Background />
      <div className="mx-auto max-w-7xl px-3 pb-10 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="leading-none">
              <h1 className="text-gold-grad font-display text-2xl font-bold uppercase tracking-[0.18em]">{view.n ? `Collection de ${view.n}` : 'Collection partagée'}</h1>
              <p className="mt-1 text-[11px] uppercase tracking-[0.42em] text-gold-500/80">Lecture seule · instantané</p>
            </div>
          </div>
          <Btn kind="primary" onClick={() => { location.href = location.pathname; }}>Gérer ma propre collection</Btn>
        </header>

        {error && <ErrorBox message={error} onRetry={reload} />}
        {!data || !stats ? <Spinner label="Chargement de la collection…" /> : (
          <div className="space-y-4">
            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon="collection" label="Skins" value={stats.owned} sub={`sur ${data.length}`} accent />
              <StatCard icon="sparkle" label="Champions" value={stats.champions} sub="avec au moins un skin" />
              <StatCard icon="value" label="Valeur catalogue" value={fmtEur(stats.valueEur)} sub="au prix de la boutique" />
              <StatCard icon="trophy" label="Succès" value={`${badges} / ${BADGES.length}`} sub={`${stats.legacy} legacy · ${stats.limited} limités`} />
            </div>
            <Card>
              <div className="flex flex-wrap gap-2">
                <input className="min-w-48 flex-1" placeholder="Chercher un champion ou un skin…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Recherche" />
                <select value={rarity} onChange={(e) => setRarity(e.target.value)} aria-label="Rareté">
                  <option value="">Toutes raretés</option>
                  {rarities.map((r) => <option key={r} value={r}>{rarityLabel(r)}</option>)}
                </select>
              </div>
            </Card>
            {groups.length === 0 ? <Empty>Aucun skin ne correspond.</Empty> : groups.map(([champ, list]) => (
              <Card key={champ} title={`${champ} · ${list.length}`}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {list.map((s) => (
                    <div key={s.id} className="glass overflow-hidden rounded-xl">
                      <SafeImg src={s.tileUrl} alt={s.name} className="h-24 w-full object-cover" />
                      <div className="flex items-center justify-between gap-1 p-2">
                        <span className="truncate text-xs">{s.name}</span>
                        <RarityBadge rarity={s.rarity} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
            <p className="text-center text-xs text-gold-500/70">Instantané figé au moment où le lien a été créé. Aucune donnée n'est enregistrée sur cet appareil.</p>
          </div>
        )}
      </div>
    </>
  );
}
