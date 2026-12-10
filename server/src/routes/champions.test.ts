import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '../db.js';
import { buildApp } from '../app.js';

describe('GET /api/champions (vue par champion)', () => {
  let db: Db;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let id: number;
  const get = async (qs = '') => (await app.inject({ method: 'GET', url: `/api/champions?accountId=${id}${qs}` })).json() as {
    name: string; skinCount: number; ownedCount: number; ownedRp: number; tileUrl: string | null; opggUrl: string;
  }[];

  beforeEach(async () => {
    db = openDb(':memory:');
    db.exec(`INSERT INTO champions (id, key, name, icon_url, tile_url) VALUES
               (103, 'Ahri', 'Ahri', NULL, 'https://t/ahri.jpg'), (238, 'Zed', 'Zed', NULL, NULL), (1, 'Annie', 'Annie', NULL, NULL);
             INSERT INTO skins (id, champion_id, name, rarity, price_rp) VALUES
               (103001, 103, 'Ahri dynastique', 'Standard', 975), (103002, 103, 'Ahri minuit', 'Epic', 1350),
               (238011, 238, 'Zed Épée de la mort', 'Epic', 1350);`);
    app = await buildApp(db, {} as never);
    id = (await app.inject({ method: 'POST', url: '/api/accounts', payload: { gameName: 'Me', tagLine: 'EUW', region: 'euw' } })).json().id;
    await app.inject({ method: 'POST', url: `/api/accounts/${id}/owned/bulk`, payload: { skinIds: [103001, 103002] } });
  });

  it('compte skins, possédés et valeur par champion, y compris sans skin', async () => {
    const list = await get();
    expect(list.map((c) => c.name)).toEqual(['Ahri', 'Annie', 'Zed']);
    expect(list[0]).toMatchObject({ skinCount: 2, ownedCount: 2, ownedRp: 2325, tileUrl: 'https://t/ahri.jpg', opggUrl: 'https://www.op.gg/champions/ahri/build' });
    expect(list[1]).toMatchObject({ skinCount: 0, ownedCount: 0, ownedRp: 0 });
    expect(list[2]).toMatchObject({ skinCount: 1, ownedCount: 0 });
  });

  it('filtre par possession et trie', async () => {
    expect((await get('&owned=yes')).map((c) => c.name)).toEqual(['Ahri']);
    expect((await get('&owned=no')).map((c) => c.name)).toEqual(['Annie', 'Zed']);
    expect((await get('&sort=skins'))[0].name).toBe('Ahri');
  });

  it('la recherche trouve le champion par le nom d\'un de ses skins', async () => {
    expect((await get('&q=' + encodeURIComponent('Épée'))).map((c) => c.name)).toEqual(['Zed']);
    expect((await get('&q=ahri')).map((c) => c.name)).toEqual(['Ahri']);
    expect(await get('&q=zzz')).toEqual([]);
  });
});
