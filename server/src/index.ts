import { buildApp } from './app.js';
import { openDb } from './db.js';
import { config } from './lib/config.js';
import { catalogIsEmpty, syncCatalog } from './services/meraki.js';

const db = openDb();
const app = await buildApp(db);

// Premier lancement : charger le catalogue de skins. Ensuite, rafraîchi si le cache a plus de 24 h.
try {
  const r = await syncCatalog(db, false);
  app.log.info(`Catalogue chargé : ${r.champions} champions, ${r.skins} skins`);
} catch (err) {
  if (catalogIsEmpty(db)) app.log.error(`Catalogue vide et indisponible : ${(err as Error).message}`);
  else app.log.warn(`Rafraîchissement du catalogue impossible : ${(err as Error).message}`);
}

await app.listen({ port: config.port, host: '127.0.0.1' });
