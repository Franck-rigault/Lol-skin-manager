import type { StatsDTO } from '../../../shared/types.js';

export interface StatMatch {
  championId: number;
  championName: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  skinId: number | null;
  skinName: string | null;
}

const rate = (wins: number, games: number) => (games === 0 ? 0 : Math.round((wins / games) * 1000) / 10);
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeStats(matches: StatMatch[]): StatsDTO {
  const games = matches.length;
  const wins = matches.filter((m) => m.win).length;
  const sum = (f: (m: StatMatch) => number) => matches.reduce((n, m) => n + f(m), 0);
  const k = sum((m) => m.kills), d = sum((m) => m.deaths), a = sum((m) => m.assists);

  const champs = new Map<number, { name: string; games: number; wins: number }>();
  const skins = new Map<number, { name: string; championName: string; games: number; wins: number }>();
  const withSkin = { games: 0, wins: 0 };
  const withoutSkin = { games: 0, wins: 0 };

  for (const m of matches) {
    const c = champs.get(m.championId) ?? { name: m.championName, games: 0, wins: 0 };
    c.games++;
    if (m.win) c.wins++;
    champs.set(m.championId, c);

    const bucket = m.skinId ? withSkin : withoutSkin;
    bucket.games++;
    if (m.win) bucket.wins++;
    if (m.skinId) {
      const s = skins.get(m.skinId) ?? { name: m.skinName ?? String(m.skinId), championName: m.championName, games: 0, wins: 0 };
      s.games++;
      if (m.win) s.wins++;
      skins.set(m.skinId, s);
    }
  }

  return {
    games,
    wins,
    winrate: rate(wins, games),
    avgKills: games ? round1(k / games) : 0,
    avgDeaths: games ? round1(d / games) : 0,
    avgAssists: games ? round1(a / games) : 0,
    kda: games ? round2((k + a) / Math.max(d, 1)) : 0,
    topChampions: [...champs.entries()]
      .map(([championId, c]) => ({ championId, championName: c.name, games: c.games, winrate: rate(c.wins, c.games) }))
      .sort((x, y) => y.games - x.games || y.winrate - x.winrate)
      .slice(0, 5),
    skinUsage: [...skins.entries()]
      .map(([skinId, s]) => ({ skinId, skinName: s.name, championName: s.championName, games: s.games, winrate: rate(s.wins, s.games) }))
      .sort((x, y) => y.games - x.games),
    withSkin: { games: withSkin.games, winrate: rate(withSkin.wins, withSkin.games) },
    withoutSkin: { games: withoutSkin.games, winrate: rate(withoutSkin.wins, withoutSkin.games) },
  };
}
