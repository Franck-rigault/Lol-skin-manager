import { useMemo, useState } from 'react';
import type { SkinDTO } from '../../../shared/types';
import { fetchAllSkins, fmtEur, fmtRp, useAsync } from '../lib';
import { Btn, Card, Empty, ErrorBox, RarityBadge, Spinner } from '../components/Ui';
import { buildSets } from './SetsPage';

type Mode = 'auto' | 'wishlist' | 'champion' | 'set';

/** Skins que l'on peut réellement acheter aujourd'hui : prix catalogue connu et disponibles en boutique. */
const buyable = (s: SkinDTO) => !s.owned && s.priceKind === 'rp' && s.priceRp > 0 && s.availability === 'Available';

export function GoalsPage({ accountId, eurPerRp, version }: { accountId: number; eurPerRp: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [budget, setBudget] = useState(25);
  const [mode, setMode] = useState<Mode>('auto');
  const [champId, setChampId] = useState<number | ''>('');
  const [setName, setSetName] = useState('');

  const sets = useMemo(() => (data ? buildSets(data).sort((a, b) => a.name.localeCompare(b.name, 'fr')) : []), [data]);
  const champs = useMemo(() => {
    const m = new Map<number, string>();
    data?.forEach((s) => m.set(s.championId, s.championName));
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }, [data]);

  const plan = useMemo(() => {
    if (!data) return null;
    const rpBudget = Math.floor(budget / eurPerRp);
    const ownedByChamp = new Map<number, number>();
    data.forEach((s) => s.owned && ownedByChamp.set(s.championId, (ownedByChamp.get(s.championId) ?? 0) + 1));
    const setOf = new Map(buildSets(data).map((s) => [s.name, s]));

    let pool = data.filter(buyable);
    if (mode === 'wishlist') pool = pool.filter((s) => s.wishlistPriority);
    if (mode === 'champion') pool = pool.filter((s) => s.championId === champId);
    if (mode === 'set') pool = pool.filter((s) => s.skinSet === setName);

    // Score : souhaits d'abord, puis champions déjà aimés, puis lignes presque finies ; divisé par le prix → meilleur rapport.
    const score = (s: SkinDTO) => {
      let v = 1;
      if (s.wishlistPriority) v += 6 - s.wishlistPriority;
      v += Math.min(3, (ownedByChamp.get(s.championId) ?? 0) * 0.4);
      const st = s.skinSet ? setOf.get(s.skinSet) : undefined;
      if (st) v += (st.owned / st.skins.length) * 2;
      return v;
    };
    const ranked = pool.map((s) => ({ s, k: score(s) / s.priceRp })).sort((a, b) => b.k - a.k);
    const picked: SkinDTO[] = [];
    let left = rpBudget;
    for (const { s } of ranked) if (s.priceRp <= left) { picked.push(s); left -= s.priceRp; }
    const spent = rpBudget - left;
    return { picked: picked.sort((a, b) => b.priceRp - a.priceRp), spent, left, candidates: pool.length };
  }, [data, budget, eurPerRp, mode, champId, setName]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data || !plan) return <Spinner label="Calcul du meilleur achat…" />;

  return (
    <div className="space-y-4">
      <Card icon="value" title="Objectif budget">
        <p className="text-sm text-gold-500">Indique ce que tu veux dépenser : l'appli propose les skins à acheter qui te font le plus progresser (ta liste de souhaits d'abord, puis tes champions et lignes déjà entamés).</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm text-gold-500">Budget (€)
            <input type="number" min="1" step="1" className="mt-1 block w-28" value={budget} onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))} />
          </label>
          <label className="text-sm text-gold-500">Cible
            <select className="mt-1 block" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="auto">Au mieux (tout le catalogue)</option>
              <option value="wishlist">Ma liste de souhaits uniquement</option>
              <option value="champion">Un champion</option>
              <option value="set">Une ligne de skins</option>
            </select>
          </label>
          {mode === 'champion' && (
            <select value={champId} onChange={(e) => setChampId(Number(e.target.value))} aria-label="Champion">
              <option value="">Choisir un champion…</option>
              {champs.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
            </select>
          )}
          {mode === 'set' && (
            <select value={setName} onChange={(e) => setSetName(e.target.value)} aria-label="Ligne">
              <option value="">Choisir une ligne…</option>
              {sets.map((s) => <option key={s.name} value={s.name}>{s.name} ({s.owned}/{s.skins.length})</option>)}
            </select>
          )}
        </div>
      </Card>

      {plan.picked.length === 0 ? (
        <Empty>{plan.candidates === 0 ? 'Aucun skin achetable ne correspond (seuls les skins actuellement en boutique, avec un prix connu, sont proposés).' : 'Ce budget ne permet d\'acheter aucun de ces skins.'}</Empty>
      ) : (
        <>
          <Card>
            <p>
              <strong className="text-gold-400">{plan.picked.length}</strong> skin{plan.picked.length > 1 ? 's' : ''} pour{' '}
              <strong className="text-gold-400">{fmtRp(plan.spent)}</strong> ({fmtEur(plan.spent * eurPerRp)}) — il resterait {fmtEur(plan.left * eurPerRp)} de ton budget.
            </p>
          </Card>
          <ul className="space-y-2">
            {plan.picked.map((s, i) => (
              <li key={s.id} className="glass animate-fade-up flex flex-wrap items-center gap-3 rounded-xl p-2" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
                {s.tileUrl && <img src={s.tileUrl} alt="" loading="lazy" className="h-12 w-20 rounded object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="truncate text-xs text-gold-500">{s.championName}{s.skinSet ? ` · ${s.skinSet}` : ''}{s.wishlistPriority ? ' · ♥ souhaité' : ''}</p>
                </div>
                <RarityBadge rarity={s.rarity} />
                <span className="w-28 text-right text-sm tabular-nums">{fmtRp(s.priceRp)}<br /><span className="text-xs text-gold-500">{fmtEur(s.priceRp * eurPerRp)}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-center text-xs text-gold-500/70">Les prix sont ceux du catalogue (sans promotion). <Btn onClick={reload}>Actualiser</Btn></p>
    </div>
  );
}
