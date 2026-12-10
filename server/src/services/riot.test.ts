import { describe, expect, it } from 'vitest';
import { RateLimiter, RiotClient, RiotError, ROUTING, type Clock } from './riot.js';
import { REGIONS } from '../../../shared/types.js';

/** Horloge simulée : sleep avance le temps sans attendre. */
function fakeClock(): Clock & { t: number; sleeps: number[] } {
  const c = { t: 0, sleeps: [] as number[], now: () => c.t, sleep: async (ms: number) => { c.sleeps.push(ms); c.t += ms; } };
  return c;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe('RateLimiter', () => {
  it('laisse passer 20 requêtes puis attend la fin de la fenêtre d\'une seconde', async () => {
    const clock = fakeClock();
    const lim = new RateLimiter([{ max: 20, perMs: 1000 }], clock);
    for (let i = 0; i < 20; i++) await lim.acquire();
    expect(clock.sleeps).toEqual([]);
    await lim.acquire();
    expect(clock.sleeps.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('respecte aussi la fenêtre longue (100 req / 2 min)', async () => {
    const clock = fakeClock();
    const lim = new RateLimiter([{ max: 20, perMs: 1000 }, { max: 100, perMs: 120_000 }], clock);
    for (let i = 0; i < 101; i++) await lim.acquire();
    expect(clock.t).toBeGreaterThanOrEqual(120_000 - 5 * 1000); // la 101e attend la fenêtre longue
  });
});

describe('RiotClient', () => {
  const mk = (responses: Response[], clock = fakeClock()) => {
    const calls: { url: string; key: string | null }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, key: new Headers(init.headers).get('x-riot-token') });
      return responses.shift()!;
    }) as unknown as typeof fetch;
    const client = new RiotClient('RGAPI-test', { fetch: fetchFn, clock, limiter: new RateLimiter([{ max: 1000, perMs: 1 }], clock) });
    return { client, calls, clock };
  };

  it('route account-v1 vers la bonne région et envoie la clé', async () => {
    const { client, calls } = mk([json(200, { puuid: 'p', gameName: 'A B', tagLine: 'EUW' })]);
    await client.getAccountByRiotId('A B', 'EUW', 'euw');
    expect(calls[0].url).toBe('https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/A%20B/EUW');
    expect(calls[0].key).toBe('RGAPI-test');
  });

  it('réessaie après un 429 en respectant Retry-After', async () => {
    const { client, calls, clock } = mk([json(429, {}, { 'retry-after': '3' }), json(200, ['EUW1_1'])]);
    expect(await client.getMatchIds('p', 'euw', 20)).toEqual(['EUW1_1']);
    expect(calls).toHaveLength(2);
    expect(clock.sleeps).toContain(3000);
  });

  it('abandonne après trop de 429', async () => {
    const { client } = mk(Array.from({ length: 5 }, () => json(429, {})));
    await expect(client.getMatchIds('p', 'euw', 20)).rejects.toMatchObject({ statusCode: 429 });
  });

  it('traduit 404 et 403 en erreurs claires', async () => {
    const a = mk([json(404, {})]);
    await expect(a.client.getRank('p', 'na')).rejects.toBeInstanceOf(RiotError);
    const b = mk([json(403, {})]);
    await expect(b.client.getRank('p', 'na')).rejects.toThrow(/expirée/);
  });

  it('refuse proprement sans clé', async () => {
    const client = new RiotClient('');
    await expect(client.getRank('p', 'euw')).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe('ROUTING', () => {
  it('couvre toutes les régions', () => {
    for (const r of REGIONS) expect(ROUTING[r]).toBeDefined();
    expect(ROUTING.na.regional).toBe('americas');
    expect(ROUTING.kr.platform).toBe('kr');
  });
});
