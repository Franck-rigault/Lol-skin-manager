import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../db.js';
import { buildApp } from '../app.js';
import {
  matchAccount, parseClientCommandLine, parseLcuDate, parseLcuSkins, parseLockfile, parseSummoner,
} from './lcu.js';

describe('parseLockfile', () => {
  it('lit port, mot de passe et protocole', () => {
    expect(parseLockfile('LeagueClient:1234:54321:s3cr3t-pw:https\n')).toEqual({ port: 54321, password: 's3cr3t-pw', protocol: 'https' });
  });
  it('rejette un contenu invalide', () => {
    expect(() => parseLockfile('n_importe:quoi')).toThrow();
    expect(() => parseLockfile('LeagueClient:1:99999999:pw:https')).toThrow(/Port/);
  });
});

describe('parseClientCommandLine', () => {
  it('extrait port et jeton de la ligne de commande', () => {
    const cmd = '"C:\\Riot Games\\LeagueClientUx.exe" --app-port=51234 --remoting-auth-token=AbC_d-123 --riotclient-app-port=9';
    expect(parseClientCommandLine(cmd)).toEqual({ port: 51234, password: 'AbC_d-123', protocol: 'https' });
    expect(parseClientCommandLine('rien d\'utile')).toBeNull();
  });
});

describe('parseLcuDate', () => {
  it('convertit le format du client et l\'ISO, sinon null', () => {
    expect(parseLcuDate('20230415T181210.000Z')).toBe('2023-04-15');
    expect(parseLcuDate('2021-02-03T10:00:00Z')).toBe('2021-02-03');
    expect(parseLcuDate('')).toBeNull();
    expect(parseLcuDate('pas une date')).toBeNull();
    expect(parseLcuDate(undefined)).toBeNull();
  });
});

describe('parseLcuSkins', () => {
  it('garde les skins possédés, écarte locations et doublons', () => {
    const skins = parseLcuSkins([
      { itemId: 103001, owned: true, ownershipType: 'OWNED', purchaseDate: '20200101T000000.000Z' },
      { itemId: 103002, owned: false },
      { itemId: 103003, rental: true },
      { itemId: 103004, ownershipType: 'RENTAL' },
      { itemId: 103001, owned: true, purchaseDate: '20210101T000000.000Z' },
      { itemId: 238011 },
      { nope: 1 },
    ]);
    expect(skins).toEqual([
      { skinId: 103001, acquiredAt: '2021-01-01' },
      { skinId: 238011, acquiredAt: null },
    ]);
  });
  it('refuse une réponse qui n\'est pas une liste', () => {
    expect(() => parseLcuSkins({ error: 'x' })).toThrow();
  });
});

describe('parseSummoner / matchAccount', () => {
  it('lit gameName+tagLine ou displayName', () => {
    expect(parseSummoner({ gameName: 'Me', tagLine: 'EUW' })).toEqual({ gameName: 'Me', tagLine: 'EUW' });
    expect(parseSummoner({ displayName: 'Me#EUW' })).toEqual({ gameName: 'Me', tagLine: 'EUW' });
    expect(() => parseSummoner({})).toThrow();
  });
  it('associe le compte sans tenir compte de la casse', () => {
    const accounts = [{ id: 1, gameName: 'Other', tagLine: 'NA1' }, { id: 2, gameName: 'Me', tagLine: 'euw' }];
    expect(matchAccount(accounts, { gameName: 'ME', tagLine: 'EUW' })?.id).toBe(2);
    expect(matchAccount(accounts, { gameName: 'Nobody', tagLine: 'EUW' })).toBeUndefined();
  });
});

describe('POST /owned/bulk avec dates (import LCU)', () => {
  let db: Db;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let id: number;
  const owned = async () =>
    db.prepare('SELECT skin_id, acquired_at, source FROM owned_skins WHERE account_id = ? ORDER BY skin_id').all(id) as { skin_id: number; acquired_at: string; source: string }[];
  const bulk = (payload: object) => app.inject({ method: 'POST', url: `/api/accounts/${id}/owned/bulk`, payload });

  beforeEach(async () => {
    db = openDb(':memory:');
    db.exec(`INSERT INTO champions (id, key, name, icon_url) VALUES (103, 'Ahri', 'Ahri', NULL);
             INSERT INTO skins (id, champion_id, name, rarity, price_rp) VALUES
               (103001, 103, 'Dynasty', 'Standard', 975), (103002, 103, 'Midnight', 'Epic', 1350), (103003, 103, 'Foxfire', 'Epic', 1350);`);
    app = await buildApp(db, {} as never);
    id = (await app.inject({ method: 'POST', url: '/api/accounts', payload: { gameName: 'Me', tagLine: 'EUW', region: 'euw' } })).json().id;
  });

  it('enregistre les dates du client, ignore les skins inconnus (ex. skins de base)', async () => {
    const res = await bulk({ items: [{ skinId: 103001, acquiredAt: '2020-05-01' }, { skinId: 103000, acquiredAt: null }], source: 'lcu' });
    expect(res.json()).toEqual({ applied: 1, ignored: 1 });
    expect(await owned()).toEqual([{ skin_id: 103001, acquired_at: '2020-05-01', source: 'lcu' }]);
  });

  it('mode add : conserve les dates existantes quand la liste n\'en fournit pas', async () => {
    await bulk({ items: [{ skinId: 103001, acquiredAt: '2020-05-01' }] });
    await bulk({ items: [{ skinId: 103001, acquiredAt: null }, { skinId: 103002, acquiredAt: '2022-01-01' }] });
    const rows = await owned();
    expect(rows.map((r) => [r.skin_id, r.acquired_at])).toEqual([[103001, '2020-05-01'], [103002, '2022-01-01']]);
  });

  it('mode replace : retire ce qui n\'est plus possédé et garde les dates des autres', async () => {
    await bulk({ items: [{ skinId: 103001, acquiredAt: '2020-05-01' }, { skinId: 103002, acquiredAt: '2021-01-01' }] });
    await bulk({ items: [{ skinId: 103002 }, { skinId: 103003, acquiredAt: '2023-03-03' }], mode: 'replace' });
    expect((await owned()).map((r) => [r.skin_id, r.acquired_at])).toEqual([[103002, '2021-01-01'], [103003, '2023-03-03']]);
  });

  it('retire de la liste de souhaits un skin devenu possédé, et accepte toujours skinIds', async () => {
    await app.inject({ method: 'PUT', url: `/api/accounts/${id}/wishlist/103001`, payload: { priority: 1 } });
    await bulk({ skinIds: [103001] });
    expect(db.prepare('SELECT COUNT(*) AS n FROM wishlist').get()).toEqual({ n: 0 });
    expect((await owned()).map((r) => r.skin_id)).toEqual([103001]);
  });
});
