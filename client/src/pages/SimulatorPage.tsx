import { useMemo, useState } from 'react';
import type { SkinDTO } from '../../../shared/types';
import { BADGES, computeStats, unlocked } from '../badges';
import { Btn, Card, Empty, ErrorBox, RarityBadge, Spinner } from '../components/Ui';
import { fetchAllSkins, fmtEur, fmtRp, useAsync } from '../lib';
import { buildSets } from './SetsPage';

export function SimulatorPage({ accountId, eurPerRp, version }: { accountId: number; eurPerRp: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [q, setQ] = useState('');
  const [basket, setBasket] = useState<number[]>([]);

  const byId = useMemo(() => new Map((data ?? []).map((s) => [s.id, s])), [data]);
  const picks = useMemo(() => basket.map((id) => byId.get(id)).filter((s): s is SkinDTO => !!s), [basket, byId]);

  const sim = useMemo(() => {
    if (!data) return null;
    const chosen = new Set(basket);
    const after = data.map((s) => (chosen.has(s.id) ? { ...s, owned: true } : s));
    const before = computeStats(data, eurPerRp), now = computeStats(after, eurPerRp);
    const newBadges = BADGES.filter((b) => !unlocked(b, before) && unlocked(b, now));
    const doneSets = (list: SkinDTO[]) => new Set(buildSets(list).filter((s) => s.owned === s.skins.length).map((s) => s.name));
    const prev = doneSets(data);
    const newSets = [...doneSets(after)].filter((n) => !prev.has(n));
    const cost = picks.filter((s) => s.priceKind === 'rp').reduce((n, s) => n + s.priceRp, 0);
    return { before, now, newBadges, newSets, cost, unpriced: picks.filter((s) => s.priceKind !== 'rp').length };
  }, [data, basket, picks, eurPerRp]);

  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (n.length < 2) return [];
    return (data ?? []).filter((s) => !s.owned && !basket.includes(s.id) && (s.name.toLowerCase().includes(n) || s.championName.toLowerCase().includes(n))).slice(0, 12);
  }, [data, q, basket]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data || !sim) return <Spinner />;

  const add = (ids: number[]) => setBasket((b) => [...new Set([...b, ...ids])]);
  const wish = data.filter((s) => s.wishlistPriority !== null && !s.owned);
  const line = (label: string, a: string, b: string) => (
    <tr key={label} className="border-t border-gold-500/10">
      <td className="py-1.5 text-gold-500">{label}</td><td className="text-right tabular-nums">{a}</td><td className="px-2 text-gold-500">→</td><td className="tabular-nums font-semibold text-hex-500">{b}</td>
    </tr>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card icon="search" title="Et si j'achète… ?">
          <input className="w-full" placeholder="Chercher un skin ou un champion (2 lettres min.)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Chercher un skin à simuler" />
          {results.length > 0 && (
            <ul className="mt-2 space-y-1">
              {results.map((s) => (
                <li key={s.id}>
                  <button className="glass flex w-full items-center gap-2 rounded-lg p-1.5 text-left hover:bg-white/10" onClick={() => { add([s.id]); setQ(''); }}>
                    {s.tileUrl && <img src={s.tileUrl} alt="" className="h-9 w-14 rounded object-cover" />}
                    <span className="min-w-0 flex-1 truncate text-sm">{s.name} <span className="text-xs text-gold-500">· {s.championName}</span></span>
                    <span className="text-xs text-gold-500">{s.priceKind === 'rp' ? fmtRp(s.priceRp) : 'hors boutique'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn onClick={() => add(wish.map((s) => s.id))} disabled={wish.length === 0}>+ Toute ma liste de souhaits ({wish.length})</Btn>
            <Btn onClick={() => setBasket([])} disabled={basket.length === 0}>Vider</Btn>
          </div>
        </Card>
        <Card title={`Panier simulé · ${picks.length}`}>
          {picks.length === 0 ? <p className="text-sm text-gold-500">Rien pour l'instant. Rien n'est acheté ni modifié : c'est juste une simulation.</p> : (
            <ul className="space-y-1.5">
              {picks.map((s) => (
                <li key={s.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{s.name}</span><RarityBadge rarity={s.rarity} />
                  <span className="w-20 text-right text-xs text-gold-500">{s.priceKind === 'rp' ? fmtRp(s.priceRp) : '—'}</span>
                  <button className="text-gold-500 hover:text-gold-300" onClick={() => setBasket((b) => b.filter((x) => x !== s.id))} aria-label={`Retirer ${s.name}`}>✕</button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-4">
        <Card icon="value" title="Effet sur ta collection">
          {picks.length === 0 ? <Empty>Ajoute des skins pour voir l'effet.</Empty> : (
            <>
              <p className="mb-2 text-sm">Coût : <strong className="text-gold-400">{fmtRp(sim.cost)}</strong> ({fmtEur(sim.cost * eurPerRp)}){sim.unpriced > 0 && <span className="text-gold-500"> · +{sim.unpriced} skin(s) hors boutique, sans prix</span>}</p>
              <table className="w-full text-sm"><tbody>
                {line('Skins possédés', String(sim.before.owned), String(sim.now.owned))}
                {line('Champions avec skin', String(sim.before.champions), String(sim.now.champions))}
                {line('Valeur catalogue', fmtEur(sim.before.valueEur), fmtEur(sim.now.valueEur))}
                {line('Lignes terminées', String(sim.before.completeSets), String(sim.now.completeSets))}
                {line('Champions complets', String(sim.before.completeChampions), String(sim.now.completeChampions))}
              </tbody></table>
            </>
          )}
        </Card>
        {picks.length > 0 && (
          <Card icon="trophy" title="Ce que ça débloque">
            {sim.newBadges.length === 0 && sim.newSets.length === 0 ? <p className="text-sm text-gold-500">Aucun nouveau succès ni ligne terminée avec ce panier.</p> : (
              <ul className="space-y-1.5 text-sm">
                {sim.newBadges.map((b) => <li key={b.id}><span className="mr-1">{b.icon}</span><strong>{b.title}</strong> <span className="text-gold-500">— {b.desc}</span></li>)}
                {sim.newSets.map((n) => <li key={n}>❂ Ligne « {n} » terminée</li>)}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
