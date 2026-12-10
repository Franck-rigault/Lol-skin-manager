import { useMemo, useState } from 'react';
import type { SkinDTO } from '../../../shared/types';
import { fetchAllSkins, fmtEur, fmtRp, useAsync } from '../lib';
import { Btn, Card, Empty, ErrorBox, Spinner } from '../components/Ui';
import { ProgressRing } from '../components/Charts';
import { Icon } from '../components/Icons';

export interface SkinSet { name: string; skins: SkinDTO[]; owned: number; champions: number; missingRp: number }

export function buildSets(skins: SkinDTO[]): SkinSet[] {
  const by = new Map<string, SkinDTO[]>();
  for (const s of skins) if (s.skinSet) (by.get(s.skinSet) ?? by.set(s.skinSet, []).get(s.skinSet)!).push(s);
  return [...by.entries()]
    .map(([name, list]) => ({
      name,
      skins: list,
      owned: list.filter((s) => s.owned).length,
      champions: new Set(list.map((s) => s.championId)).size,
      missingRp: list.filter((s) => !s.owned && s.priceKind === 'rp').reduce((n, s) => n + s.priceRp, 0),
    }))
    .filter((s) => s.skins.length >= 2);
}

export function SetsPage({ accountId, eurPerRp, version }: { accountId: number; eurPerRp: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'pct' | 'owned' | 'missing' | 'name'>('pct');
  const [onlyStarted, setOnlyStarted] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const sets = useMemo(() => (data ? buildSets(data) : []), [data]);
  const visible = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = sets.filter((s) => (!n || s.name.toLowerCase().includes(n)) && (!onlyStarted || n || s.owned > 0));
    const pct = (s: SkinSet) => s.owned / s.skins.length;
    const cmp = {
      pct: (a: SkinSet, b: SkinSet) => Number(b.owned === b.skins.length) - Number(a.owned === a.skins.length) || pct(b) - pct(a) || b.owned - a.owned,
      owned: (a: SkinSet, b: SkinSet) => b.owned - a.owned || pct(b) - pct(a),
      missing: (a: SkinSet, b: SkinSet) => Number(a.owned === a.skins.length) - Number(b.owned === b.skins.length) || a.missingRp - b.missingRp,
      name: (a: SkinSet, b: SkinSet) => a.name.localeCompare(b.name, 'fr'),
    }[sort];
    return list.sort(cmp);
  }, [sets, q, sort, onlyStarted]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner label="Analyse des lignes de skins…" />;

  const done = sets.filter((s) => s.owned === s.skins.length).length;
  const started = sets.filter((s) => s.owned > 0).length;

  return (
    <div className="space-y-4">
      <Card icon="sparkle" title="Lignes de skins">
        <p className="text-sm text-gold-500">
          Une ligne regroupe les skins d'un même thème sur plusieurs champions (K/DA, Gardiennes des étoiles, Arcane…).
          Tu en as <strong className="text-gold-300">{started}</strong> entamée{started > 1 ? 's' : ''} et <strong className="text-gold-300">{done}</strong> complète{done > 1 ? 's' : ''}, sur {sets.length}.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input className="min-w-[14rem] flex-1" placeholder="Rechercher une ligne…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une ligne" />
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Tri">
            <option value="pct">Tri : avancement</option>
            <option value="missing">Tri : le moins cher à finir</option>
            <option value="owned">Tri : skins possédés</option>
            <option value="name">Tri : nom</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-gold-500">
            <input type="checkbox" checked={onlyStarted} onChange={(e) => setOnlyStarted(e.target.checked)} /> Entamées seulement
          </label>
        </div>
      </Card>

      {visible.length === 0 ? <Empty>Aucune ligne à afficher. Décoche « Entamées seulement » pour tout voir.</Empty> : (
        <ul className="space-y-2">
          {visible.map((s, i) => {
            const pct = (s.owned / s.skins.length) * 100;
            const complete = s.owned === s.skins.length;
            const isOpen = open === s.name;
            return (
              <li key={s.name} className="glass animate-fade-up overflow-hidden rounded-xl" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => setOpen(isOpen ? null : s.name)} aria-expanded={isOpen}>
                  <ProgressRing id={`set-${i}`} pct={pct} size={44} stroke={4}>
                    <span className="text-[11px] font-bold text-gold-300">{complete ? <Icon name="check" className="h-4 w-4 text-gold-400" strokeWidth={3} /> : s.owned}</span>
                  </ProgressRing>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-bold">{s.name}</p>
                    <p className="text-xs text-gold-500">{s.owned} / {s.skins.length} skins · {s.champions} champion{s.champions > 1 ? 's' : ''}</p>
                  </div>
                  <div className="text-right text-sm">
                    {complete ? <span className="text-gold-400">Complète ✓</span> : s.missingRp > 0 ? <><span className="text-gold-300">{fmtRp(s.missingRp)}</span><br /><span className="text-xs text-gold-500">{fmtEur(s.missingRp * eurPerRp)} pour finir</span></> : <span className="text-xs text-gold-500">Reste hors boutique</span>}
                  </div>
                </button>
                {isOpen && (
                  <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3 sm:grid-cols-4 md:grid-cols-6">
                    {s.skins.map((k) => (
                      <div key={k.id} className={`relative overflow-hidden rounded-lg border ${k.owned ? 'border-gold-500/60' : 'border-white/10 opacity-60 saturate-50'}`} title={k.name}>
                        {k.tileUrl && <img src={k.tileUrl} alt={k.name} loading="lazy" className="aspect-[3/2] w-full object-cover" />}
                        <p className="truncate bg-night-950/80 px-1.5 py-1 text-[11px]">{k.name}</p>
                        {k.owned && <span className="absolute right-1 top-1 rounded bg-gold-500 px-1 text-[10px] font-bold text-night-950">✓</span>}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-center text-xs text-gold-500/70"><Btn onClick={reload}>Actualiser</Btn></p>
    </div>
  );
}
