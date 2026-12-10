import { useEffect, useMemo, useState } from 'react';
import { fetchAllSkins, fmtEur, useAsync } from '../lib';
import { BADGES, computeStats, unlocked, type Tier } from '../badges';
import { Card, ErrorBox, Spinner } from '../components/Ui';
import { ShareCard } from '../components/ShareCard';

const TIER: Record<Tier, { label: string; from: string; to: string }> = {
  bronze: { label: 'Bronze', from: '#b87a4b', to: '#6e4326' },
  silver: { label: 'Argent', from: '#dfe6ee', to: '#7d8b9c' },
  gold: { label: 'Or', from: '#f6dc8e', to: '#b08a2e' },
  mythic: { label: 'Mythique', from: '#e58cff', to: '#5a7cff' },
};

export function TrophiesPage({ accountId, eurPerRp, version, accountLabel }: { accountId: number; eurPerRp: number; version: number; accountLabel: string }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const stats = useMemo(() => (data ? computeStats(data, eurPerRp) : null), [data, eurPerRp]);
  const [fresh, setFresh] = useState<string[]>([]);

  // Succès débloqués depuis la dernière visite : on les mémorise par compte et on célèbre les nouveaux.
  useEffect(() => {
    if (!stats) return;
    const key = `lsm-badges-${accountId}`;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* rien de mémorisé */ }
    const now = BADGES.filter((b) => unlocked(b, stats)).map((b) => b.id);
    const news = now.filter((id) => !seen.includes(id));
    localStorage.setItem(key, JSON.stringify(now));
    if (news.length) {
      setFresh(news);
      const t = setTimeout(() => setFresh([]), 6000);
      return () => clearTimeout(t);
    }
  }, [stats, accountId]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data || !stats) return <Spinner label="Calcul des succès…" />;

  const done = BADGES.filter((b) => unlocked(b, stats));
  const toast = fresh.length ? BADGES.filter((b) => fresh.includes(b.id)) : [];

  return (
    <div className="space-y-4">
      {toast.length > 0 && (
        <div className="trophy-toast glass fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl !border-gold-500 px-5 py-3 text-center shadow-[0_0_40px_-6px_rgba(224,168,46,.9)]" role="status">
          <p className="text-gold-grad font-display text-lg font-bold uppercase tracking-wider">
            {toast.length === 1 ? 'Succès débloqué !' : `${toast.length} succès débloqués !`}
          </p>
          <p className="text-sm text-gold-300">{toast.slice(0, 3).map((b) => b.title).join(' · ')}{toast.length > 3 ? '…' : ''}</p>
          {Array.from({ length: 14 }, (_, i) => <i key={i} className="confetti" style={{ '--a': `${i * 25.7}deg`, '--c': ['#e0a82e', '#c45bd6', '#2ec9d6', '#d9534f'][i % 4] } as React.CSSProperties} />)}
        </div>
      )}

      <Card icon="trophy" title="Succès">
        <p className="text-sm text-gold-500">
          <strong className="text-gold-300">{done.length}</strong> / {BADGES.length} débloqués · {stats.owned} skins · {fmtEur(stats.valueEur)} de valeur catalogue
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-night-800">
          <div className="h-full rounded-full bg-gradient-to-r from-gold-600 to-gold-300 transition-all duration-1000" style={{ width: `${(done.length / BADGES.length) * 100}%` }} />
        </div>
      </Card>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BADGES.map((b, i) => {
          const ok = unlocked(b, stats);
          const v = Math.min(b.value(stats), b.goal);
          const t = TIER[b.tier];
          return (
            <li
              key={b.id}
              className={`glass animate-fade-up relative flex items-center gap-3 overflow-hidden rounded-xl p-3 ${ok ? '!border-gold-500/50' : 'opacity-70'} ${fresh.includes(b.id) ? 'badge-new' : ''}`}
              style={{ animationDelay: `${Math.min(i, 14) * 25}ms` }}
            >
              <div
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-2xl font-bold text-night-950 ${ok ? 'badge-shine' : 'grayscale'}`}
                style={{ background: ok ? `linear-gradient(135deg, ${t.from}, ${t.to})` : '#2a4268', boxShadow: ok ? `0 0 18px -2px ${t.from}` : 'none' }}
              >
                <span aria-hidden>{ok ? b.icon : '🔒'}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-bold">{b.title} <span className="text-[10px] font-normal uppercase tracking-wider text-gold-500">{t.label}</span></p>
                <p className="text-xs text-gold-500">{b.desc}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-night-800">
                  <div className="h-full rounded-full" style={{ width: `${(v / b.goal) * 100}%`, background: `linear-gradient(90deg, ${t.from}, ${t.to})` }} />
                </div>
                <p className="mt-0.5 text-[10px] text-gold-500/80">{ok ? 'Débloqué ✓' : `${Math.round(v).toLocaleString('fr-FR')} / ${b.goal.toLocaleString('fr-FR')}`}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <ShareCard skins={data} stats={stats} badgesDone={done.length} badgesTotal={BADGES.length} accountLabel={accountLabel} />
    </div>
  );
}
