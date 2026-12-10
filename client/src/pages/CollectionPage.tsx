import { ChampionFx, fxFor } from '../components/ChampionFx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChampionDTO, SkinDTO } from '../../../shared/types';
import { api, availabilityLabel, fmtEur, fmtRp, rarityLabel, useAsync } from '../lib';
import { SkinCard } from '../components/SkinCard';
import { SkinModal } from '../components/SkinModal';
import { Btn, Card, Empty, ErrorBox, SafeImg, Spinner } from '../components/Ui';
import { Tilt } from '../components/Tilt';
import { STATIC, downloadExport } from '../static/staticApi';

const exportProps = (id: number, f: 'csv' | 'json') => (STATIC ? { onClick: () => void downloadExport(id, f) } : { href: `/api/accounts/${id}/export.${f}` });
import { CountUp } from '../components/CountUp';
import { Icon } from '../components/Icons';
import { ProgressRing } from '../components/Charts';

/* ───── Champion sélectionné, synchronisé avec l'adresse (#champion/103) : le bouton « retour » du navigateur fonctionne ───── */
function useSelectedChampion(): [number | null, (id: number | null) => void] {
  const read = () => {
    const m = /^#champion\/(\d+)$/.exec(window.location.hash);
    return m ? Number(m[1]) : null;
  };
  const [id, setId] = useState<number | null>(read);
  useEffect(() => {
    const onHash = () => setId(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const select = useCallback((next: number | null) => {
    if (next === null) history.pushState(null, '', window.location.pathname + window.location.search);
    else window.location.hash = `champion/${next}`;
    setId(next);
    window.scrollTo({ top: 0 });
  }, []);
  return [id, select];
}

export function CollectionPage({
  accountId, eurPerRp, onChanged,
}: {
  accountId: number | null;
  eurPerRp: number;
  /** Appelé après une modification de la collection (pour rafraîchir les compteurs). */
  onChanged: () => void;
}) {
  const [championId, select] = useSelectedChampion();
  return championId === null ? (
    <ChampionList accountId={accountId} eurPerRp={eurPerRp} onSelect={select} onChanged={onChanged} />
  ) : (
    <ChampionDetail championId={championId} accountId={accountId} eurPerRp={eurPerRp} onBack={() => select(null)} onChanged={onChanged} />
  );
}

/* ═════════════════════ Vue 1 : tous les champions ═════════════════════ */

function ChampionList({
  accountId, eurPerRp, onSelect, onChanged,
}: {
  accountId: number | null;
  eurPerRp: number;
  onSelect: (id: number) => void;
  onChanged: () => void;
}) {
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [owned, setOwned] = useState('');
  const [sort, setSort] = useState('name');
  const [showImport, setShowImport] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  const list = useAsync(() => {
    const p = new URLSearchParams({ accountId: String(accountId ?? 0), sort });
    if (debouncedQ) p.set('q', debouncedQ);
    if (owned) p.set('owned', owned);
    return api<ChampionDTO[]>(`/champions?${p}`);
  }, [accountId, debouncedQ, owned, sort]);

  const all = useAsync(() => api<ChampionDTO[]>(`/champions?accountId=${accountId ?? 0}`), [accountId]);
  const champs = list.data ?? [];
  const totals = useMemo(
    () => champs.reduce((t, c) => ({ owned: t.owned + c.ownedCount, skins: t.skins + c.skinCount }), { owned: 0, skins: 0 }),
    [champs],
  );

  return (
    <div className="space-y-4">
      {accountId && all.data && <Hero champs={all.data} eurPerRp={eurPerRp} />}
      <Card>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <input className="col-span-2" placeholder="Rechercher un champion ou un skin…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Recherche" />
          <select value={owned} onChange={(e) => setOwned(e.target.value)} aria-label="Possession" disabled={!accountId}>
            <option value="">Tous les champions</option>
            <option value="yes">Avec au moins un skin</option>
            <option value="no">Sans aucun skin</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Tri">
            <option value="name">Tri : nom</option>
            <option value="owned">Tri : skins possédés</option>
            <option value="value">Tri : valeur possédée</option>
            <option value="skins">Tri : nombre de skins</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-gold-500">
            {champs.length} champion{champs.length > 1 ? 's' : ''}
            {accountId ? ` · ${totals.owned} / ${totals.skins} skins possédés` : ''}
          </span>
          {accountId && (
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => setShowImport((v) => !v)}>Importer</Btn>
              <Btn {...exportProps(accountId, 'csv')}>Export CSV</Btn>
              <Btn {...exportProps(accountId, 'json')}>Export JSON</Btn>
            </div>
          )}
        </div>
        {showImport && accountId && <ImportBox accountId={accountId} onDone={() => { setShowImport(false); list.reload(); onChanged(); }} />}
      </Card>

      {!accountId && <p className="rounded border border-night-600 p-3 text-sm text-gold-500">Ajoute un compte (en haut à droite) pour suivre tes skins.</p>}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Spinner />}
      {!list.loading && !list.error && champs.length === 0 && <Empty>Aucun champion ne correspond.</Empty>}

      <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {champs.map((c, i) => (
          <ChampionCard key={c.id} index={i} champ={c} showProgress={!!accountId} eurPerRp={eurPerRp} onOpen={() => onSelect(c.id)} />
        ))}
      </div>
    </div>
  );
}

function Hero({ champs, eurPerRp }: { champs: ChampionDTO[]; eurPerRp: number }) {
  const owned = champs.reduce((n, c) => n + c.ownedCount, 0);
  const total = champs.reduce((n, c) => n + c.skinCount, 0);
  const rp = champs.reduce((n, c) => n + c.ownedRp, 0);
  const withSkin = champs.filter((c) => c.ownedCount > 0).length;
  const pct = total ? (owned / total) * 100 : 0;
  return (
    <section className="glass relative flex flex-wrap items-center gap-6 overflow-hidden rounded-2xl p-5">
      <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gold-500/15 blur-3xl" />
      <ProgressRing id="hero" pct={pct} size={116} stroke={9}>
        <div className="text-center leading-none">
          <div className="font-display text-2xl font-bold text-gold-300"><CountUp value={pct} format={(n) => n.toFixed(1).replace('.', ',')} /><span className="text-sm">%</span></div>
          <div className="mt-1 text-[10px] uppercase tracking-widest text-gold-500">complété</div>
        </div>
      </ProgressRing>
      <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <HeroStat icon="collection" label="Skins possédés" value={<CountUp value={owned} />} sub={`sur ${total.toLocaleString('fr-FR')}`} />
        <HeroStat icon="value" label="Valeur catalogue" value={<CountUp value={rp * eurPerRp} format={fmtEur} />} sub={fmtRp(rp)} />
        <HeroStat icon="trophy" label="Champions avec skin" value={<CountUp value={withSkin} />} sub={`sur ${champs.length}`} />
        <HeroStat icon="sparkle" label="Moyenne par champion" value={<CountUp value={withSkin ? owned / withSkin : 0} format={(n) => n.toFixed(1).replace('.', ',')} />} sub="skins (parmi ceux qui en ont)" />
      </div>
    </section>
  );
}

function HeroStat({ icon, label, value, sub }: { icon: 'collection' | 'value' | 'trophy' | 'sparkle'; label: string; value: React.ReactNode; sub: string }) {
  return (
    <div className="relative">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-500"><Icon name={icon} className="h-3.5 w-3.5" />{label}</p>
      <p className="text-gold-grad mt-1 font-display text-3xl font-bold">{value}</p>
      <p className="text-xs text-gold-500/80">{sub}</p>
    </div>
  );
}

function ChampionCard({ champ, showProgress, eurPerRp, onOpen, index }: { champ: ChampionDTO; showProgress: boolean; eurPerRp: number; onOpen: () => void; index: number }) {
  const pct = champ.skinCount ? (champ.ownedCount / champ.skinCount) * 100 : 0;
  const complete = champ.skinCount > 0 && champ.ownedCount === champ.skinCount;
  return (
    <Tilt
      style={{ '--glow': complete ? '#e0a82e' : '#c8aa6e', '--i': index } as React.CSSProperties}
      className={`glow-card group overflow-hidden rounded-xl bg-night-900/80 ${champ.ownedCount > 0 ? 'owned-glow' : 'border border-white/10'}`}
    >
      <button onClick={onOpen} className="block w-full text-left">
        <div className="relative aspect-[3/2] w-full overflow-hidden bg-night-800">
          <SafeImg
            src={champ.tileUrl ?? champ.iconUrl}
            alt={champ.name}
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-110 ${showProgress && champ.ownedCount === 0 ? 'opacity-60 saturate-50 group-hover:opacity-100 group-hover:saturate-100' : ''}`}
          />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-night-950 via-night-950/60 to-transparent" />
          <h3 className="absolute inset-x-2.5 bottom-2 truncate font-display text-base font-bold tracking-wide drop-shadow" title={champ.name}>{champ.name}</h3>
          {showProgress && champ.skinCount > 0 && (
            <div className="absolute right-1.5 top-1.5">
              <ProgressRing id={`c${champ.id}`} pct={pct} size={38} stroke={4}>
                <span className="text-[11px] font-bold text-gold-300">{complete ? <Icon name="check" className="h-4 w-4 text-gold-400" strokeWidth={3} /> : champ.ownedCount}</span>
              </ProgressRing>
            </div>
          )}
        </div>
        <div className="px-2.5 py-2">
          <p className="text-xs text-gold-500">
            {showProgress ? `${champ.ownedCount} / ${champ.skinCount}` : champ.skinCount} skin{champ.skinCount > 1 ? 's' : ''}
            {showProgress && champ.ownedRp > 0 && <span className="text-gold-400"> · {fmtEur(champ.ownedRp * eurPerRp)}</span>}
          </p>
        </div>
      </button>
    </Tilt>
  );
}

/* ═════════════════════ Vue 2 : les skins d'un champion ═════════════════════ */

function ChampionDetail({
  championId, accountId, eurPerRp, onBack, onChanged,
}: {
  championId: number;
  accountId: number | null;
  eurPerRp: number;
  onBack: () => void;
  onChanged: () => void;
}) {
  const champs = useAsync(() => api<ChampionDTO[]>(`/champions?accountId=${accountId ?? 0}`), [accountId]);
  const skinsQ = useAsync(() => api<{ items: SkinDTO[] }>(`/skins?championId=${championId}&accountId=${accountId ?? 0}&limit=200&sort=release`), [championId, accountId]);

  const [skins, setSkins] = useState<SkinDTO[]>([]);
  useEffect(() => { if (skinsQ.data) setSkins(skinsQ.data.items); }, [skinsQ.data]);

  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState('');
  const [availability, setAvailability] = useState('');
  const [owned, setOwned] = useState('');
  const [sort, setSort] = useState('release');
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const champ = champs.data?.find((c) => c.id === championId);

  const patchLocal = (id: number, patch: Partial<SkinDTO>) => setSkins((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const toggleOwned = async (s: SkinDTO) => {
    if (!accountId) return;
    const next = !s.owned;
    await api(`/accounts/${accountId}/owned/${s.id}`, { method: 'PUT', json: { owned: next } });
    patchLocal(s.id, { owned: next, wishlistPriority: next ? null : s.wishlistPriority });
    onChanged();
  };
  const toggleWishlist = async (s: SkinDTO) => {
    if (!accountId) return;
    if (s.wishlistPriority) {
      await api(`/accounts/${accountId}/wishlist/${s.id}`, { method: 'DELETE' });
      patchLocal(s.id, { wishlistPriority: null });
    } else {
      await api(`/accounts/${accountId}/wishlist/${s.id}`, { method: 'PUT', json: { priority: 2 } });
      patchLocal(s.id, { wishlistPriority: 2 });
    }
  };
  const safe = (fn: (s: SkinDTO) => Promise<void>) => (s: SkinDTO) => fn(s).catch((e: Error) => setError(e.message));

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = skins.filter(
      (s) =>
        (!needle || s.name.toLowerCase().includes(needle)) &&
        (!rarity || s.rarity === rarity) &&
        (!availability || s.availability === availability) &&
        (!owned || (owned === 'yes') === s.owned),
    );
    const cmp: Record<string, (a: SkinDTO, b: SkinDTO) => number> = {
      release: (a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || a.id - b.id,
      price: (a, b) => b.priceRp - a.priceRp || a.id - b.id,
      name: (a, b) => a.name.localeCompare(b.name, 'fr'),
    };
    return out.sort(cmp[sort]);
  }, [skins, q, rarity, availability, owned, sort]);

  const ownedSkins = skins.filter((s) => s.owned);
  const ownedRp = ownedSkins.reduce((n, s) => n + s.priceRp, 0);
  // Raretés et disponibilités réellement présentes pour CE champion (pas la liste globale)
  const raritiesHere = [...new Set(skins.map((s) => s.rarity))];
  const availHere = [...new Set(skins.map((s) => s.availability))];

  return (
    <div className="space-y-4">
      <div className="glass relative overflow-hidden rounded-2xl !border-gold-500/40" style={{ '--fx': champ ? fxFor(champ.key).color : '#c8aa6e' } as React.CSSProperties}>
        {champ?.tileUrl && <img src={champ.tileUrl} alt="" className="champ-banner-img absolute inset-0 h-full w-full object-cover blur-[2px]" aria-hidden />}
        {champ && <ChampionFx key={champ.id} champKey={champ.key} />}
        <div className="absolute inset-0 bg-gradient-to-r from-night-950/90 via-night-950/50 to-transparent" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-4 p-4">
          <Btn onClick={onBack}><Icon name="back" className="h-4 w-4" /> Tous les champions</Btn>
          <SafeImg src={champ?.iconUrl} alt={champ?.name ?? ''} className="champ-portrait h-14 w-14 rounded-full border border-gold-500 object-cover" />
          <div className="min-w-0 flex-1">
            <h2 key={champ?.id} className="champ-title text-gold-grad font-display text-3xl font-bold tracking-wide">{champ?.name ?? '…'}</h2>
            <p className="text-sm text-gold-500">
              {skins.length} skin{skins.length > 1 ? 's' : ''}
              {accountId && (
                <> · <strong className="text-gold-300">{ownedSkins.length}</strong> possédé{ownedSkins.length > 1 ? 's' : ''}
                  {ownedRp > 0 && <> · {fmtRp(ownedRp)} ({fmtEur(ownedRp * eurPerRp)})</>}</>
              )}
            </p>
          </div>
          {champ && <Btn href={champ.opggUrl}>Voir sur op.gg ↗</Btn>}
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <input className="col-span-2 md:col-span-1" placeholder="Nom du skin…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Recherche" />
          <select value={rarity} onChange={(e) => setRarity(e.target.value)} aria-label="Rareté">
            <option value="">Toutes raretés</option>
            {raritiesHere.map((r) => <option key={r} value={r}>{rarityLabel(r)}</option>)}
          </select>
          <select value={availability} onChange={(e) => setAvailability(e.target.value)} aria-label="Disponibilité">
            <option value="">Toute disponibilité</option>
            {availHere.map((a) => <option key={a} value={a}>{availabilityLabel(a)}</option>)}
          </select>
          <select value={owned} onChange={(e) => setOwned(e.target.value)} aria-label="Possession" disabled={!accountId}>
            <option value="">Possédés ou non</option>
            <option value="yes">Possédés</option>
            <option value="no">Non possédés</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Tri">
            <option value="release">Tri : date de sortie</option>
            <option value="price">Tri : prix</option>
            <option value="name">Tri : nom</option>
          </select>
        </div>
      </Card>

      {error && <ErrorBox message={error} />}
      {skinsQ.error && <ErrorBox message={skinsQ.error} onRetry={skinsQ.reload} />}
      {skinsQ.loading && !skinsQ.data && <Spinner />}
      {!skinsQ.loading && !skinsQ.error && visible.length === 0 && <Empty>Aucun skin ne correspond à ces filtres.</Empty>}

      <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {visible.map((s, i) => (
          <SkinCard key={s.id} index={i} skin={s} canEdit={!!accountId} onOpen={() => setOpenId(s.id)}
            onToggleOwned={() => safe(toggleOwned)(s)} onToggleWishlist={() => safe(toggleWishlist)(s)} />
        ))}
      </div>

      {openId !== null && (
        <SkinModal skinId={openId} accountId={accountId} eurPerRp={eurPerRp} onClose={() => setOpenId(null)}
          onToggleOwned={async (s) => { await toggleOwned(s); }}
          onToggleWishlist={async (s) => { await toggleWishlist(s); }} />
      )}
    </div>
  );
}

/* ═════════════════════ Import ═════════════════════ */

function ImportBox({ accountId, onDone }: { accountId: number; onDone: () => void }) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ applied: number; unmatched: string[] }>(`/accounts/${accountId}/import`, { method: 'POST', json: { text, mode } });
      setMsg(`${r.applied} skin(s) importé(s)${r.unmatched.length ? ` — ${r.unmatched.length} ligne(s) non reconnue(s) : ${r.unmatched.slice(0, 5).join(' | ')}` : ''}`);
      if (r.applied > 0 || r.unmatched.length === 0) setTimeout(onDone, r.unmatched.length ? 4000 : 800);
    } catch (e) {
      setMsg(`Échec : ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 border-t border-night-700 pt-3">
      {STATIC ? (
        <p className="text-xs text-gold-500">
          Plus rapide, sur le PC où LoL est installé : lance et connecte le client LoL, ouvre PowerShell (touche Windows, tape « powershell ») et colle cette ligne, rien à installer :
          <code className="mt-1 block select-all break-all rounded bg-night-800 px-2 py-1.5 text-gold-300">irm {location.origin}{import.meta.env.BASE_URL}import-lol.ps1 | iex</code>
          Le script lit ton inventaire sur ton PC et ouvre ce site avec tes skins (avec leurs dates d'obtention) ; rien n'est envoyé à un serveur.
        </p>
      ) : (
        <p className="text-xs text-gold-500">
          Plus rapide : lance le client LoL puis, dans un terminal à la racine du projet, <code className="rounded bg-night-800 px-1">npm run lcu-import</code> importe
          toute ta collection avec les dates d'obtention.
        </p>
      )}
      <p className="text-xs text-gold-500">Sinon, un skin par ligne : un identifiant (ex. 103001), ou « Champion;Nom du skin » tel qu'affiché dans l'appli. Le CSV exporté par l'appli est accepté tel quel.</p>
      <textarea className="h-28 w-full font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder={'103001\n238011'} aria-label="Liste de skins" />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1"><input type="radio" checked={mode === 'add'} onChange={() => setMode('add')} /> Ajouter</label>
        <label className="flex items-center gap-1"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Remplacer toute la collection</label>
        <Btn kind="primary" onClick={run} disabled={busy || !text.trim()}>{busy ? 'Import…' : 'Importer'}</Btn>
        <input type="file" accept=".csv,.txt" aria-label="Fichier" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
      </div>
      {msg && <p className="text-sm text-hex-500">{msg}</p>}
    </div>
  );
}
