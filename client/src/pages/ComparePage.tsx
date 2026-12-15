import { useMemo, useState } from 'react';
import type { SkinDTO } from '../../../shared/types';
import { fetchAllSkins, fmtEur, fmtRp, useAsync } from '../lib';
import { Card, Empty, ErrorBox, SafeImg, Spinner } from '../components/Ui';
import { fxFor } from '../components/ChampionFx';

interface Side { id: number; name: string; key: string; skins: SkinDTO[] }

const HIGH = new Set(['Legendary', 'Ultimate', 'Mythic', 'Transcendent', 'Exalted']);

function summarize(sd: Side) {
  const mine = sd.skins.filter((s) => s.owned);
  const priced = (l: SkinDTO[]) => l.filter((s) => s.priceKind === 'rp').reduce((n, s) => n + s.priceRp, 0);
  const best = [...mine].sort((a, b) => b.priceRp - a.priceRp)[0];
  return {
    total: sd.skins.length, owned: mine.length, pct: sd.skins.length ? Math.round((mine.length / sd.skins.length) * 100) : 0,
    valueRp: priced(mine), missingRp: priced(sd.skins.filter((s) => !s.owned && s.availability === 'Available')),
    high: mine.filter((s) => HIGH.has(s.rarity)).length, legacy: mine.filter((s) => s.availability === 'Legacy' || s.availability === 'Limited').length,
    wish: sd.skins.filter((s) => s.wishlistPriority !== null).length, best, mine,
  };
}

export function ComparePage({ accountId, eurPerRp, version }: { accountId: number; eurPerRp: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [a, setA] = useState<number | ''>('');
  const [b, setB] = useState<number | ''>('');

  const champs = useMemo<Side[]>(() => {
    const m = new Map<number, Side>();
    for (const s of data ?? []) (m.get(s.championId) ?? m.set(s.championId, { id: s.championId, name: s.championName, key: s.championKey, skins: [] }).get(s.championId)!).skins.push(s);
    return [...m.values()].sort((x, y) => x.name.localeCompare(y.name, 'fr'));
  }, [data]);

  // Par défaut : les deux champions dont tu as le plus de skins.
  const [ia, ib] = useMemo(() => {
    const top = [...champs].sort((x, y) => y.skins.filter((s) => s.owned).length - x.skins.filter((s) => s.owned).length);
    return [a || top[0]?.id || 0, b || top[1]?.id || 0];
  }, [champs, a, b]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const sa = champs.find((c) => c.id === ia), sb = champs.find((c) => c.id === ib);
  if (!sa || !sb) return <Empty>Pas assez de champions pour comparer.</Empty>;
  const A = summarize(sa), B = summarize(sb);

  const rows: { label: string; a: number; b: number; fmt?: (n: number) => string; lowerBetter?: boolean }[] = [
    { label: 'Skins possédés', a: A.owned, b: B.owned },
    { label: 'Progression', a: A.pct, b: B.pct, fmt: (n) => `${n} %` },
    { label: 'Valeur possédée', a: A.valueRp, b: B.valueRp, fmt: (n) => `${fmtRp(n)} · ${fmtEur(n * eurPerRp)}` },
    { label: 'Skins rares (Légendaire +)', a: A.high, b: B.high },
    { label: 'Skins legacy / limités', a: A.legacy, b: B.legacy },
    { label: 'Souhaits', a: A.wish, b: B.wish },
    { label: 'Coût pour tout acheter (boutique)', a: A.missingRp, b: B.missingRp, fmt: (n) => `${fmtRp(n)} · ${fmtEur(n * eurPerRp)}`, lowerBetter: true },
  ];

  const pick = (v: number, set: (n: number) => void, label: string) => (
    <select value={v} onChange={(e) => set(Number(e.target.value))} aria-label={label} className="w-full">
      {champs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
  const head = (sd: Side, sm: ReturnType<typeof summarize>) => {
    const fx = fxFor(sd.key);
    return (
      <div className="glass overflow-hidden rounded-2xl" style={{ boxShadow: `0 0 36px -14px ${fx.color}` }}>
        <SafeImg src={(sm.best ?? sd.skins[0]).splashUrl} alt={sd.name} className="h-36 w-full object-cover" />
        <div className="space-y-1 p-3">
          <h3 className="font-display text-xl font-bold uppercase tracking-wider" style={{ color: fx.color }}>{sd.name}</h3>
          <p className="text-xs text-gold-500">{sm.owned} / {sm.total} skins{sm.best ? ` · plus précieux : ${sm.best.name}` : ''}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
        {pick(ia, setA, 'Premier champion')}
        <span className="pb-2 font-display text-gold-500">VS</span>
        {pick(ib, setB, 'Second champion')}
      </div>
      <div className="grid grid-cols-2 gap-3">{head(sa, A)}{head(sb, B)}</div>
      <Card title="Face à face">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((r) => {
              const win = r.a === r.b ? 0 : (r.a > r.b) !== !!r.lowerBetter ? 1 : 2;
              const f = r.fmt ?? String;
              return (
                <tr key={r.label} className="border-t border-gold-500/10">
                  <td className={`w-2/5 py-2 text-right tabular-nums ${win === 1 ? 'font-bold text-hex-500' : ''}`}>{f(r.a)}</td>
                  <td className="px-2 py-2 text-center text-xs uppercase tracking-wide text-gold-500">{r.label}</td>
                  <td className={`w-2/5 py-2 tabular-nums ${win === 2 ? 'font-bold text-hex-500' : ''}`}>{f(r.b)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {[[sa, A], [sb, B]].map(([sd, sm]) => (
          <Card key={(sd as Side).id} title={`Skins possédés · ${(sd as Side).name}`}>
            {(sm as ReturnType<typeof summarize>).mine.length === 0 ? <p className="text-sm text-gold-500">Aucun pour l'instant.</p> : (
              <div className="grid grid-cols-3 gap-1.5">
                {(sm as ReturnType<typeof summarize>).mine.map((s) => <SafeImg key={s.id} src={s.tileUrl} alt={s.name} className="h-16 w-full rounded object-cover" />)}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
