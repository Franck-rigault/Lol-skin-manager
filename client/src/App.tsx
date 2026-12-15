import { useEffect, useRef, useState } from 'react';
import { REGIONS, type AccountDTO, type SettingsDTO } from '../../shared/types';
import { STATIC, api, useAsync } from './lib';
import { Background } from './components/Background';
import { Icon, type IconName } from './components/Icons';
import { Logo } from './components/Logo';
import { Btn, ErrorBox, Modal, Spinner } from './components/Ui';
import { CollectionPage } from './pages/CollectionPage';
import { ValuePage } from './pages/ValuePage';
import { WishlistPage } from './pages/WishlistPage';
import { SettingsPage } from './pages/SettingsPage';
import { HistoryPage } from './pages/HistoryPage';
import { UnplayedPage } from './pages/UnplayedPage';
import { SetsPage } from './pages/SetsPage';
import { GoalsPage } from './pages/GoalsPage';
import { TrophiesPage } from './pages/TrophiesPage';
import { ComparePage } from './pages/ComparePage';
import { SimulatorPage } from './pages/SimulatorPage';
import { NewsPage } from './pages/NewsPage';
import { RaritiesPage } from './pages/RaritiesPage';
import { SharePage } from './pages/SharePage';
import { applyTheme, currentTheme, type Theme } from './theme';

type Account = AccountDTO & { opggUrl: string };

/** Lien « #import=… » produit par `npm run lcu-site` : inventaire du client LoL, lu une seule fois puis effacé de l'adresse. */
interface PendingImport { n: string; t: string; r: string; s: [number, string][] }
const PENDING: PendingImport | null = (() => {
  try {
    const m = /^#import=([\w-]+)$/.exec(location.hash);
    if (!m) return null;
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    history.replaceState(null, '', location.pathname + location.search);
    return p && typeof p.n === 'string' && Array.isArray(p.s) ? p : null;
  } catch {
    return null;
  }
})();
type Tab = 'collection' | 'compare' | 'sim' | 'rarities' | 'news' | 'share' | 'sets' | 'goals' | 'trophies' | 'value' | 'history' | 'unplayed' | 'wishlist' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName; needsAccount: boolean }[] = [
  { id: 'collection', label: 'Collection', icon: 'collection', needsAccount: false },
  { id: 'compare', label: 'Duel', icon: 'sword', needsAccount: true },
  { id: 'sets', label: 'Lignes', icon: 'sparkle', needsAccount: true },
  { id: 'goals', label: 'Budget', icon: 'value', needsAccount: true },
  { id: 'sim', label: 'Simulateur', icon: 'search', needsAccount: true },
  { id: 'trophies', label: 'Succès', icon: 'trophy', needsAccount: true },
  { id: 'rarities', label: 'Raretés', icon: 'sparkle', needsAccount: true },
  { id: 'news', label: 'Sorties', icon: 'history', needsAccount: true },
  { id: 'value', label: 'Valeur', icon: 'value', needsAccount: true },
  { id: 'history', label: 'Historique', icon: 'sword', needsAccount: true },
  { id: 'unplayed', label: 'Jamais joués', icon: 'moon', needsAccount: true },
  { id: 'wishlist', label: 'Souhaits', icon: 'heart', needsAccount: true },
  { id: 'share', label: 'Partage', icon: 'external', needsAccount: true },
  { id: 'settings', label: 'Réglages', icon: 'settings', needsAccount: false },
];

export default function App() {
  const accounts = useAsync(() => api<Account[]>('/accounts'), []);
  const settingsQ = useAsync(() => api<SettingsDTO>('/settings'), []);
  const [settings, setSettings] = useState<SettingsDTO>();
  const [activeId, setActiveId] = useState<number | null>(() => Number(localStorage.getItem('activeAccount')) || null);
  const [tab, setTab] = useState<Tab>('collection');
  const [version, setVersion] = useState(0); // incrémenté à chaque changement de collection
  const [adding, setAdding] = useState(false);
  // Bouton « Installer l'appli » : proposé par le navigateur (Chrome/Edge/Android) quand la PWA est installable.
  const [installEv, setInstallEv] = useState<{ prompt: () => Promise<void> } | null>(null);
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setInstallEv(e as unknown as { prompt: () => Promise<void> }); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', () => setInstallEv(null));
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  const [theme, setTheme] = useState<Theme>(currentTheme);
  const toggleTheme = () => { const t: Theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(t); setTheme(t); };

  const [notice, setNotice] = useState<string | null>(null);
  const importing = useRef(false);

  useEffect(() => { if (settingsQ.data) setSettings(settingsQ.data); }, [settingsQ.data]);

  useEffect(() => {
    if (!PENDING || !accounts.data || importing.current) return;
    importing.current = true;
    (async () => {
      try {
        const same = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
        let acc = accounts.data!.find((a) => same(a.gameName, PENDING.n) && same(a.tagLine, PENDING.t));
        if (!acc) {
          const region = (REGIONS as readonly string[]).includes(PENDING.r) ? PENDING.r : 'euw';
          acc = await api<Account>('/accounts', { method: 'POST', json: { gameName: PENDING.n, tagLine: PENDING.t, region, label: null } });
        }
        const r = await api<{ applied: number }>(`/accounts/${acc.id}/owned/bulk`, {
          method: 'POST',
          json: { items: PENDING.s.map(([skinId, d]) => ({ skinId, acquiredAt: d || null })), mode: 'add', source: 'lcu' },
        });
        setActiveId(acc.id);
        setTab('collection');
        changed();
        setNotice(`✓ ${r.applied} skin(s) importé(s) depuis ton client LoL pour ${PENDING.n}#${PENDING.t}.`);
      } catch (e) {
        setNotice(`⚠ Import impossible : ${(e as Error).message}`);
      }
    })();
  }, [accounts.data]);

  const list = accounts.data ?? [];
  const active = list.find((a) => a.id === activeId) ?? list[0] ?? null;
  useEffect(() => {
    if (active) localStorage.setItem('activeAccount', String(active.id));
  }, [active]);

  const changed = () => { setVersion((v) => v + 1); accounts.reload(); };

  if (accounts.error || settingsQ.error) {
    return (
      <>
        <Background />
        <ErrorBox message={`${accounts.error ?? settingsQ.error} — le serveur est-il lancé ? (npm run dev)`} onRetry={() => { accounts.reload(); settingsQ.reload(); }} />
      </>
    );
  }
  if (!accounts.data || !settings) {
    return (
      <>
        <Background />
        <div className="grid min-h-screen place-items-center"><div className="flex flex-col items-center gap-3"><Logo size={72} /><Spinner label="Chargement de ta collection…" /></div></div>
      </>
    );
  }

  const currentTab = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <Background />
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-3 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="leading-none">
              <h1 className="text-gold-grad font-display text-2xl font-bold uppercase tracking-[0.18em]">LoL Skins</h1>
              <p className="mt-1 text-[11px] uppercase tracking-[0.42em] text-gold-500/80">Manager</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {list.length > 0 && (
              <label className="glass flex items-center gap-2 rounded-xl py-1 pl-3 pr-1">
                <Icon name="user" className="h-4 w-4 text-gold-500" />
                <select
                  className="!border-0 !bg-transparent !shadow-none"
                  value={active?.id}
                  onChange={(e) => setActiveId(Number(e.target.value))}
                  aria-label="Compte"
                >
                  {list.map((a) => (
                    <option key={a.id} value={a.id}>{a.label ? `${a.label} — ` : ''}{a.gameName}#{a.tagLine} ({a.region.toUpperCase()}) · {a.ownedCount}</option>
                  ))}
                </select>
              </label>
            )}
            {active && <Btn href={active.opggUrl}>op.gg <Icon name="external" className="h-3.5 w-3.5" /></Btn>}
            <Btn onClick={() => setAdding(true)}>+ Compte</Btn>
            <Btn onClick={toggleTheme}>{theme === 'dark' ? '☀ Clair' : '☾ Sombre'}</Btn>
            {installEv && <Btn kind="primary" onClick={() => { void installEv.prompt(); setInstallEv(null); }}>Installer l'appli</Btn>}
          </div>
        </header>

        <nav className="glass sticky top-2 z-30 mb-5 flex gap-1 overflow-x-auto rounded-2xl p-1.5" aria-label="Sections">
          {TABS.filter((t) => !(STATIC && (t.id === 'history' || t.id === 'unplayed'))).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`group flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 font-display text-sm font-semibold uppercase tracking-wider transition duration-200 ${
                tab === t.id
                  ? 'btn-primary shadow-[0_0_24px_-6px_rgba(200,170,110,.9)]'
                  : 'text-gold-300 hover:bg-white/10'
              }`}
            >
              <Icon name={t.icon} className={`h-[18px] w-[18px] transition group-hover:scale-110 ${tab === t.id ? '' : 'text-gold-500'}`} />
              {t.label}
            </button>
          ))}
        </nav>

        {notice && (
          <div className="glass animate-fade-up mb-4 flex items-center justify-between gap-3 rounded-xl !border-gold-500/50 px-4 py-3" role="status">
            <span>{notice}</span>
            <button className="text-gold-500 hover:text-gold-300" onClick={() => setNotice(null)} aria-label="Fermer">✕</button>
          </div>
        )}
        <main className="flex-1 pb-10">
          <div key={`${tab}-${active?.id ?? 0}`} className="animate-fade-up">
            {currentTab.needsAccount && !active ? (
              <div className="p-10 text-center">
                <p className="mb-4 text-gold-500">Cette section nécessite un compte.</p>
                <Btn kind="primary" onClick={() => setAdding(true)}>Ajouter mon compte</Btn>
              </div>
            ) : tab === 'collection' ? (
              <CollectionPage accountId={active?.id ?? null} eurPerRp={settings.eurPerRp} onChanged={changed} />
            ) : tab === 'compare' ? (
              <ComparePage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} />
            ) : tab === 'sim' ? (
              <SimulatorPage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} />
            ) : tab === 'rarities' ? (
              <RaritiesPage accountId={active!.id} version={version} />
            ) : tab === 'news' ? (
              <NewsPage accountId={active!.id} version={version} />
            ) : tab === 'share' ? (
              <SharePage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} accountLabel={active!.label || active!.gameName} />
            ) : tab === 'sets' ? (
              <SetsPage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} />
            ) : tab === 'goals' ? (
              <GoalsPage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} />
            ) : tab === 'trophies' ? (
              <TrophiesPage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} accountLabel={active!.label || active!.gameName} />
            ) : tab === 'value' ? (
              <ValuePage accountId={active!.id} settings={settings} version={version} />
            ) : tab === 'history' ? (
              <HistoryPage accountId={active!.id} opggUrl={active!.opggUrl} onChanged={changed} />
            ) : tab === 'unplayed' ? (
              <UnplayedPage accountId={active!.id} eurPerRp={settings.eurPerRp} version={version} />
            ) : tab === 'wishlist' ? (
              <WishlistPage accountId={active!.id} eurPerRp={settings.eurPerRp} />
            ) : (
              <SettingsPage settings={settings} onSaved={(s) => { setSettings(s); setVersion((v) => v + 1); }} />
            )}
          </div>
        </main>

        <footer className="border-t border-gold-500/15 py-5 text-center text-xs text-gold-500/70">
          LoL Skin Manager n'est ni approuvé ni sponsorisé par Riot Games (not endorsed by Riot Games) et ne reflète pas les opinions de Riot Games.
          League of Legends et Riot Games sont des marques de Riot Games, Inc. Liens op.gg à titre indicatif ; aucune donnée n'en est extraite.
        </footer>
      </div>

      {adding && <AddAccount onClose={() => setAdding(false)} onCreated={(a) => { setAdding(false); setActiveId(a.id); accounts.reload(); }} />}
    </>
  );
}

function AddAccount({ onClose, onCreated }: { onClose: () => void; onCreated: (a: AccountDTO) => void }) {
  const [gameName, setGameName] = useState('');
  const [tagLine, setTagLine] = useState('');
  const [region, setRegion] = useState<string>('euw');
  const [label, setLabel] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onCreated(await api<AccountDTO>('/accounts', { method: 'POST', json: { gameName, tagLine, region, label: label || null } }));
    } catch (e2) {
      setErr((e2 as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 p-6">
        <h2 className="text-gold-grad font-display text-xl font-bold uppercase tracking-wider">Ajouter un compte</h2>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input required placeholder="Nom d'invocateur (Riot ID)" value={gameName} onChange={(e) => setGameName(e.target.value)} aria-label="Nom Riot" />
          <input required placeholder="#TAG" className="w-28" value={tagLine} onChange={(e) => setTagLine(e.target.value)} aria-label="Tag" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Région">
            {REGIONS.map((r) => <option key={r} value={r}>{r.toUpperCase()}</option>)}
          </select>
          <input placeholder="Étiquette (optionnel : main, smurf…)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Étiquette" />
        </div>
        {err && <p className="text-sm text-red-300" role="alert">⚠ {err}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Annuler</Btn>
          <Btn kind="primary" type="submit" disabled={busy}>Ajouter</Btn>
        </div>
      </form>
    </Modal>
  );
}
