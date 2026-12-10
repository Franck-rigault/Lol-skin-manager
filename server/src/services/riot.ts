import type { Region } from '../../../shared/types.js';

/** Routage Riot : `platform` pour league-v4, `regional` pour account-v1 et match-v5. */
export const ROUTING: Record<Region, { platform: string; regional: 'europe' | 'americas' | 'asia' | 'sea' }> = {
  euw: { platform: 'euw1', regional: 'europe' },
  eune: { platform: 'eun1', regional: 'europe' },
  tr: { platform: 'tr1', regional: 'europe' },
  ru: { platform: 'ru', regional: 'europe' },
  me1: { platform: 'me1', regional: 'europe' },
  na: { platform: 'na1', regional: 'americas' },
  br: { platform: 'br1', regional: 'americas' },
  lan: { platform: 'la1', regional: 'americas' },
  las: { platform: 'la2', regional: 'americas' },
  kr: { platform: 'kr', regional: 'asia' },
  jp: { platform: 'jp1', regional: 'asia' },
  oce: { platform: 'oc1', regional: 'sea' },
  sg: { platform: 'sg2', regional: 'sea' },
  ph: { platform: 'ph2', regional: 'sea' },
  tw: { platform: 'tw2', regional: 'sea' },
  th: { platform: 'th2', regional: 'sea' },
  vn: { platform: 'vn2', regional: 'sea' },
};

export class RiotError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

/* ───── Types (sous-ensemble des réponses Riot) ───── */
export interface RiotAccount {
  puuid: string;
  gameName: string;
  tagLine: string;
}
export interface RiotParticipant {
  puuid: string;
  championId: number;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  item0: number; item1: number; item2: number; item3: number; item4: number; item5: number; item6: number;
}
export interface RiotMatch {
  metadata: { matchId: string };
  info: { gameCreation: number; gameDuration: number; queueId: number; participants: RiotParticipant[] };
}
export interface RiotRankEntry {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface RiotApi {
  getAccountByRiotId(gameName: string, tagLine: string, region: Region): Promise<RiotAccount>;
  getMatchIds(puuid: string, region: Region, count: number): Promise<string[]>;
  getMatch(matchId: string, region: Region): Promise<RiotMatch>;
  getRank(puuid: string, region: Region): Promise<RiotRankEntry[]>;
}

/* ───── Limiteur de débit : fenêtres glissantes (clé de dev : 20 req/s et 100 req/2 min) ───── */
export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}
export const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };

export class RateLimiter {
  private stamps: number[] = [];
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private limits: { max: number; perMs: number }[] = [{ max: 20, perMs: 1000 }, { max: 100, perMs: 120_000 }],
    private clock: Clock = realClock,
  ) {}

  /** Résout quand une requête peut partir ; les appels sont servis dans l'ordre (file d'attente). */
  acquire(): Promise<void> {
    const next = this.chain.then(async () => {
      for (;;) {
        const now = this.clock.now();
        const longest = Math.max(...this.limits.map((l) => l.perMs));
        this.stamps = this.stamps.filter((t) => now - t < longest);
        let wait = 0;
        for (const l of this.limits) {
          const recent = this.stamps.filter((t) => now - t < l.perMs);
          if (recent.length >= l.max) wait = Math.max(wait, recent[recent.length - l.max] + l.perMs - now);
        }
        if (wait <= 0) break;
        await this.clock.sleep(wait);
      }
      this.stamps.push(this.clock.now());
    });
    this.chain = next.catch(() => undefined);
    return next;
  }
}

/* ───── Client HTTP ───── */
export class RiotClient implements RiotApi {
  constructor(
    private apiKey: string,
    private opts: { fetch?: typeof fetch; limiter?: RateLimiter; clock?: Clock; maxRetries?: number } = {},
  ) {}

  private async get<T>(host: string, path: string): Promise<T> {
    if (!this.apiKey) throw new RiotError(503, 'Clé API Riot manquante : renseigne RIOT_API_KEY dans le fichier .env puis relance le serveur.');
    const doFetch = this.opts.fetch ?? fetch;
    const limiter = (this.opts.limiter ??= new RateLimiter());
    const clock = this.opts.clock ?? realClock;
    const maxRetries = this.opts.maxRetries ?? 3;

    for (let attempt = 0; ; attempt++) {
      await limiter.acquire();
      const res = await doFetch(`https://${host}.api.riotgames.com${path}`, { headers: { 'X-Riot-Token': this.apiKey } });
      if (res.ok) return (await res.json()) as T;
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get('retry-after')) || 1;
        await clock.sleep(retryAfter * 1000);
        continue;
      }
      if (res.status === 429) throw new RiotError(429, 'Limite de requêtes Riot atteinte : réessaie dans quelques minutes.');
      if (res.status === 404) throw new RiotError(404, 'Introuvable chez Riot (Riot ID ou région incorrects ?).');
      if (res.status === 401 || res.status === 403) {
        throw new RiotError(502, 'Clé API Riot invalide ou expirée (les clés de développement durent 24 h).');
      }
      throw new RiotError(502, `Erreur de l'API Riot (HTTP ${res.status}).`);
    }
  }

  getAccountByRiotId(gameName: string, tagLine: string, region: Region) {
    return this.get<RiotAccount>(
      ROUTING[region].regional,
      `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    );
  }
  getMatchIds(puuid: string, region: Region, count: number) {
    return this.get<string[]>(ROUTING[region].regional, `/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=${count}`);
  }
  getMatch(matchId: string, region: Region) {
    return this.get<RiotMatch>(ROUTING[region].regional, `/lol/match/v5/matches/${matchId}`);
  }
  getRank(puuid: string, region: Region) {
    return this.get<RiotRankEntry[]>(ROUTING[region].platform, `/lol/league/v4/entries/by-puuid/${puuid}`);
  }
}
