import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../db.js';
import { buildApp } from '../app.js';
import { computeStats } from './stats.js';
import { mapMatch } from './matches.js';
import type { RiotApi, RiotMatch, RiotParticipant } from './riot.js';

const PUUID = 'puuid-me';
const part = (over: Partial<RiotParticipant>): RiotParticipant => ({
  puuid: PUUID, championId: 103, win: true, kills: 5, deaths: 2, assists: 7,
  item0: 3020, item1: 0, item2: 0, item3: 0, item4: 0, item5: 0, item6: 3340, ...over,
});
const match = (id: string, me: Partial<RiotParticipant>, created = 1_700_000_000_000): RiotMatch => ({
  metadata: { matchId: id },
  info: { gameCreation: created, gameDuration: 1800, queueId: 420, participants: [part({ puuid: 'other', championId: 1 }), part(me)] },
});

class FakeRiot implements RiotApi {
  matches: Record<string, RiotMatch> = {};
  calls = { account: 0, ids: 0, match: 0 };
  async getAccountByRiotId() { this.calls.account++; return { puuid: PUUID, gameName: 'Me', tagLine: 'EUW' }; }
  async getMatchIds() { this.calls.ids++; return Object.keys(this.matches); }
  async getMatch(id: string) { this.calls.match++; return this.matches[id]; }
  async getRank() { return [{ queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'II', leaguePoints: 40, wins: 10, losses: 8 }]; }
}

describe('mapMatch', () => {
  it('extrait les stats du joueur et ignore les parties où il est absent', () => {
    const m = mapMatch(match('EUW1_1', { kills: 9, deaths: 1, assists: 3, win: false }), PUUID)!;
    expect(m).toMatchObject({ matchId: 'EUW1_1', championId: 103, win: false, kills: 9, durationSec: 1800, queueId: 420 });
    expect(m.items).toHaveLength(7);
    expect(m.playedAt).toBe(new Date(1_700_000_000_000).toISOString());
    expect(mapMatch(match('EUW1_1', {}), 'inconnu')).toBeNull();
  });
});

describe('computeStats', () => {
  const base = { championId: 103, championName: 'Ahri', kills: 4, deaths: 2, assists: 6, skinId: null, skinName: null };
  it('calcule winrate, KDA et champions les plus joués', () => {
    const s = computeStats([
      { ...base, win: true },
      { ...base, win: false, deaths: 0 },
      { ...base, championId: 238, championName: 'Zed', win: true, skinId: 238011, skinName: 'Death Sworn' },
    ]);
    expect(s.games).toBe(3);
    expect(s.winrate).toBe(66.7);
    expect(s.kda).toBe(7.5); // (12 kills + 18 assists) / 4 morts
    expect(s.topChampions[0]).toEqual({ championId: 103, championName: 'Ahri', games: 2, winrate: 50 });
  });
  it('sépare parties avec et sans skin possédé', () => {
    const s = computeStats([
      { ...base, win: true, skinId: 1, skinName: 'Dynasty' },
      { ...base, win: false, skinId: 1, skinName: 'Dynasty' },
      { ...base, win: true },
    ]);
    expect(s.withSkin).toEqual({ games: 2, winrate: 50 });
    expect(s.withoutSkin).toEqual({ games: 1, winrate: 100 });
    expect(s.skinUsage).toEqual([{ skinId: 1, skinName: 'Dynasty', championName: 'Ahri', games: 2, winrate: 50 }]);
  });
  it('vide : zéros, sans division par zéro', () => {
    expect(computeStats([])).toMatchObject({ games: 0, winrate: 0, kda: 0 });
  });
});

describe('API historique (client Riot simulé)', () => {
  let db: Db;
  let riot: FakeRiot;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let accountId: number;

  beforeEach(async () => {
    db = openDb(':memory:');
    db.exec(`INSERT INTO champions (id, key, name, icon_url) VALUES (103, 'Ahri', 'Ahri', 'http://i/ahri.png'), (238, 'Zed', 'Zed', NULL);
             INSERT INTO skins (id, champion_id, name, rarity, price_rp) VALUES (103001, 103, 'Dynasty', 'Standard', 975),
               (103002, 103, 'Midnight', 'Epic', 1350), (238011, 238, 'Death Sworn', 'Epic', 1350);`);
    riot = new FakeRiot();
    app = await buildApp(db, riot);
    const res = await app.inject({ method: 'POST', url: '/api/accounts', payload: { gameName: 'Me', tagLine: 'EUW', region: 'euw' } });
    accountId = res.json().id;
  });

  it('synchronise, met en cache et ne retélécharge pas les parties connues', async () => {
    riot.matches = { EUW1_1: match('EUW1_1', {}, 2_000), EUW1_2: match('EUW1_2', { championId: 238, win: false }, 1_000) };
    const first = await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    expect(first.json()).toEqual({ fetched: 2, cached: 0, total: 2 });

    riot.matches.EUW1_3 = match('EUW1_3', {}, 3_000);
    const second = await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    expect(second.json()).toEqual({ fetched: 1, cached: 2, total: 3 });
    expect(riot.calls.match).toBe(3); // jamais plus d'un téléchargement par partie
    expect(riot.calls.account).toBe(1); // puuid mémorisé
  });

  it('liste les parties récentes d\'abord, avec champion et objets', async () => {
    riot.matches = { EUW1_1: match('EUW1_1', {}, 1_000), EUW1_2: match('EUW1_2', { championId: 238 }, 2_000) };
    await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    const list = (await app.inject({ method: 'GET', url: `/api/accounts/${accountId}/matches` })).json();
    expect(list.map((m: { matchId: string }) => m.matchId)).toEqual(['EUW1_2', 'EUW1_1']);
    expect(list[0]).toMatchObject({ championName: 'Zed', items: [3020, 0, 0, 0, 0, 0, 3340] });
  });

  it('attribue le skin seulement s\'il est le seul possédé pour le champion', async () => {
    riot.matches = { EUW1_1: match('EUW1_1', { championId: 103 }, 2_000), EUW1_2: match('EUW1_2', { championId: 238 }, 1_000) };
    await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    const own = (ids: number[]) => app.inject({ method: 'POST', url: `/api/accounts/${accountId}/owned/bulk`, payload: { skinIds: ids, mode: 'replace' } });
    const skinOf = async (champ: string) =>
      (await app.inject({ method: 'GET', url: `/api/accounts/${accountId}/matches` })).json().find((m: { championName: string }) => m.championName === champ).skinName;

    await own([103001, 238011]);
    expect(await skinOf('Ahri')).toBe('Dynasty');
    expect(await skinOf('Zed')).toBe('Death Sworn');
    await own([103001, 103002]); // deux skins Ahri : ambigu
    expect(await skinOf('Ahri')).toBeNull();

    await own([238011]);
    const stats = (await app.inject({ method: 'GET', url: `/api/accounts/${accountId}/stats` })).json();
    expect(stats.withSkin.games).toBe(1);
    expect(stats.skinUsage[0].skinName).toBe('Death Sworn');
  });

  it('renvoie 404 pour un compte inconnu et expose le rang', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/accounts/999/matches/sync' })).statusCode).toBe(404);
    await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    const rank = (await app.inject({ method: 'GET', url: `/api/accounts/${accountId}/rank` })).json();
    expect(rank[0]).toMatchObject({ tier: 'GOLD', rank: 'II', leaguePoints: 40 });
  });

  it("liste les skins possédés dont le champion n'a jamais été joué (parties en cache)", async () => {
    riot.matches = { EUW1_1: match('EUW1_1', { championId: 103 }) }; // seulement Ahri joué
    await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/matches/sync` });
    await app.inject({ method: 'POST', url: `/api/accounts/${accountId}/owned/bulk`, payload: { skinIds: [103001, 238011] } });
    const res = (await app.inject({ method: 'GET', url: `/api/accounts/${accountId}/unplayed` })).json();
    expect(res.matchesAnalyzed).toBe(1);
    expect(res.items.map((s: { name: string }) => s.name)).toEqual(['Death Sworn']);
    expect(res.totalRp).toBe(1350);
  });
});
