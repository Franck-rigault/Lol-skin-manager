import { useMemo, useState } from 'react';
import type { MatchDTO, RankDTO, StatsDTO, SyncResultDTO } from '../../../shared/types';
import { api, fmtDate, useAsync } from '../lib';
import { Btn, Card, Empty, ErrorBox, SafeImg, Spinner, StatCard } from '../components/Ui';
import { CountUp } from '../components/CountUp';
import { ProgressRing } from '../components/Charts';

const QUEUES: Record<number, string> = {
  400: 'Normale (Draft)', 420: 'Classée Solo/Duo', 430: 'Normale (à l\'aveugle)', 440: 'Classée Flex',
  450: 'ARAM', 480: 'Swiftplay', 490: 'Partie rapide', 700: 'Clash', 1700: 'Arena', 1900: 'URF', 0: 'Personnalisée',
};
const TIERS: Record<string, string> = {
  IRON: 'Fer', BRONZE: 'Bronze', SILVER: 'Argent', GOLD: 'Or', PLATINUM: 'Platine', EMERALD: 'Émeraude',
  DIAMOND: 'Diamant', MASTER: 'Maître', GRANDMASTER: 'Grand Maître', CHALLENGER: 'Challenger',
};
const RANK_QUEUES: Record<string, string> = { RANKED_SOLO_5x5: 'Solo/Duo', RANKED_FLEX_SR: 'Flex' };

const duration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const ago = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000;
  if (h < 1) return `il y a ${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `il y a ${Math.round(h)} h`;
  return fmtDate(iso);
};

export function HistoryPage({
  accountId, opggUrl, onChanged,
}: {
  accountId: number;
  opggUrl: string;
  onChanged: () => void;
}) {
  const matches = useAsync(() => api<MatchDTO[]>(`/accounts/${accountId}/matches?limit=20`), [accountId]);
  const all = useAsync(() => api<MatchDTO[]>(`/accounts/${accountId}/matches?limit=200`), [accountId, matches.data?.length]);
  const stats = useAsync(() => api<StatsDTO>(`/accounts/${accountId}/stats`), [accountId]);
  const meta = useAsync(() => api<{ ddragonVersion: string | null }>('/meta'), []);
  const rank = useAsync(() => api<RankDTO[]>(`/accounts/${accountId}/rank`).catch(() => [] as RankDTO[]), [accountId, matches.data?.length]);

  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sync = async () => {
    setSyncing(true);
    setMsg(null);
    try {
      const r = await api<SyncResultDTO>(`/accounts/${accountId}/matches/sync`, { method: 'POST', json: {} });
      setMsg({ ok: true, text: `${r.fetched} nouvelle(s) partie(s) récupérée(s), ${r.total} en cache.` });
      matches.reload();
      stats.reload();
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSyncing(false);
    }
  };

  // Par champion : parties avec un skin identifié vs sans (Riot ne donne pas le skin joué : voir la note plus bas).
  const perChamp = useMemo(() => {
    const m = new Map<number, { name: string; w: [number, number]; wo: [number, number] }>();
    for (const x of all.data ?? []) {
      const e = m.get(x.championId) ?? m.set(x.championId, { name: x.championName, w: [0, 0], wo: [0, 0] }).get(x.championId)!;
      const t = x.skinId ? e.w : e.wo;
      t[0]++; if (x.win) t[1]++;
    }
    const pct = (t: [number, number]) => (t[0] ? Math.round((t[1] / t[0]) * 100) : null);
    return [...m.values()].filter((e) => e.w[0] + e.wo[0] >= 3 && e.w[0] > 0)
      .map((e) => ({ name: e.name, with: e.w[0], withPct: pct(e.w), without: e.wo[0], withoutPct: pct(e.wo) }))
      .sort((a, b) => b.with - a.with).slice(0, 8);
  }, [all.data]);

  const ver = meta.data?.ddragonVersion;
  const list = matches.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Btn kind="primary" onClick={sync} disabled={syncing}>{syncing ? 'Récupération…' : 'Actualiser depuis Riot'}</Btn>
        <Btn href={opggUrl}>Profil op.gg ↗</Btn>
        {msg && <span className={`text-sm ${msg.ok ? 'text-hex-500' : 'text-red-300'}`} role={msg.ok ? 'status' : 'alert'}>{msg.ok ? '' : '⚠ '}{msg.text}</span>}
      </div>

      {matches.error && <ErrorBox message={matches.error} onRetry={matches.reload} />}
      {matches.loading && !matches.data && <Spinner />}

      {stats.data && stats.data.games > 0 && (
        <>
          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard icon="sword" label="Parties en cache" value={<CountUp value={stats.data.games} />} />
            <WinrateCard winrate={stats.data.winrate} games={stats.data.games} wins={stats.data.wins} />
            <StatCard icon="trophy" label="KDA moyen" value={<CountUp value={stats.data.kda} format={(n) => n.toFixed(2).replace('.', ',')} />} sub={`${stats.data.avgKills} / ${stats.data.avgDeaths} / ${stats.data.avgAssists}`} />
            <StatCard icon="sparkle" label="Avec skin possédé" value={<CountUp value={stats.data.withSkin.winrate} format={(n) => n.toFixed(0) + ' %'} />} sub={`${stats.data.withSkin.games} partie${stats.data.withSkin.games > 1 ? "s" : ""}`} />
            <StatCard icon="moon" label="Sans skin" value={<CountUp value={stats.data.withoutSkin.winrate} format={(n) => n.toFixed(0) + ' %'} />} sub={`${stats.data.withoutSkin.games} partie${stats.data.withoutSkin.games > 1 ? "s" : ""}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Champions les plus joués">
              <ul className="space-y-1.5 text-sm">
                {stats.data.topChampions.map((c) => (
                  <li key={c.championId} className="flex justify-between"><span>{c.championName}</span><span className="tabular-nums text-gold-500">{c.games} partie{c.games > 1 ? "s" : ""} · {c.winrate} %</span></li>
                ))}
              </ul>
            </Card>
            <Card title="Rentabilité de mes skins">
              {stats.data.skinUsage.length === 0 ? (
                <p className="text-sm text-gold-500">Aucune partie jouée avec un skin identifié. Marque tes skins comme possédés dans Collection.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {stats.data.skinUsage.slice(0, 6).map((s) => (
                    <li key={s.skinId} className="flex justify-between gap-2"><span className="truncate">{s.skinName} <span className="text-gold-500">({s.championName})</span></span><span className="tabular-nums text-gold-500">{s.games} · {s.winrate} %</span></li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Classement">
              {(rank.data ?? []).length === 0 ? (
                <p className="text-sm text-gold-500">Non classé, ou à récupérer après une première actualisation.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {rank.data!.map((r) => (
                    <li key={r.queueType}>
                      <strong>{RANK_QUEUES[r.queueType] ?? r.queueType}</strong> : {TIERS[r.tier] ?? r.tier} {r.rank} — {r.leaguePoints} LP{' '}
                      <span className="text-gold-500">({r.wins}V {r.losses}D)</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          {perChamp.length > 0 && (
            <Card title="Avec / sans skin, par champion">
              <ul className="space-y-1.5 text-sm">
                {perChamp.map((c) => (
                  <li key={c.name} className="flex justify-between gap-2"><span>{c.name}</span>
                    <span className="tabular-nums text-gold-500">avec skin : {c.withPct} % ({c.with}) · sans : {c.withoutPct === null ? '—' : `${c.withoutPct} % (${c.without})`}</span></li>
                ))}
              </ul>
            </Card>
          )}
          <p className="text-xs text-gold-500/80">Riot ne fournit pas le skin joué en partie : il est déduit quand tu ne possèdes qu'un seul skin pour le champion. Les parties sur un champion avec plusieurs skins comptent « sans skin ».</p>
        </>
      )}

      {!matches.loading && !matches.error && list.length === 0 && (
        <Empty>Aucune partie en cache. Clique sur « Actualiser depuis Riot » (clé API Riot requise dans le fichier .env).</Empty>
      )}

      <ul className="stagger space-y-2">
        {list.map((m, i) => (
          <li key={m.matchId} style={{ '--i': i } as React.CSSProperties} className={`glass flex flex-wrap items-center gap-3 rounded-xl border-l-4 p-2 transition hover:translate-x-1 ${m.win ? '!border-l-hex-500 bg-gradient-to-r from-hex-500/10 to-transparent' : '!border-l-red-500 bg-gradient-to-r from-red-500/10 to-transparent'}`}>
            <div className="w-16 text-center text-xs">
              <p className={`font-bold ${m.win ? 'text-hex-500' : 'text-red-400'}`}>{m.win ? 'VICTOIRE' : 'DÉFAITE'}</p>
              <p className="text-gold-500">{duration(m.durationSec)}</p>
            </div>
            <SafeImg src={m.championIcon} alt={m.championName} className="h-11 w-11 rounded-lg ring-1 ring-gold-500/40" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{m.championName}</p>
              <p className="truncate text-xs text-gold-500">
                {m.skinName ? `✦ ${m.skinName}` : 'sans skin identifié'} · {QUEUES[m.queueId ?? 0] ?? `File ${m.queueId}`} · {ago(m.playedAt)}
              </p>
            </div>
            <div className="text-center tabular-nums">
              <p className="font-semibold">{m.kills} / {m.deaths} / {m.assists}</p>
              <p className="text-xs text-gold-500">{((m.kills + m.assists) / Math.max(m.deaths, 1)).toFixed(2)} KDA</p>
            </div>
            <div className="flex gap-0.5" aria-label="Objets">
              {m.items.map((id, i) =>
                id && ver ? <img key={i} src={`https://ddragon.leagueoflegends.com/cdn/${ver}/img/item/${id}.png`} alt={`Objet ${id}`} loading="lazy" className="h-7 w-7 rounded" />
                  : <span key={i} className="h-7 w-7 rounded bg-night-700" />,
              )}
            </div>
            {m.championKey && <Btn href={`https://www.op.gg/champions/${m.championKey.toLowerCase()}/build`}>op.gg ↗</Btn>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function WinrateCard({ winrate, games, wins }: { winrate: number; games: number; wins: number }) {
  return (
    <div className="glass flex items-center gap-3 rounded-2xl p-3.5 ring-1 ring-gold-500/60 shadow-[0_0_32px_-10px_rgba(200,170,110,.7)]">
      <ProgressRing id="wr" pct={winrate} size={58} stroke={6}>
        <span className="text-[11px] font-bold text-gold-300">{Math.round(winrate)}%</span>
      </ProgressRing>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-500">Winrate</p>
        <p className="text-gold-grad font-display text-2xl font-bold"><CountUp value={winrate} format={(n) => n.toFixed(1).replace('.', ',') + ' %'} /></p>
        <p className="text-xs text-gold-500">{wins}V · {games - wins}D</p>
      </div>
    </div>
  );
}
