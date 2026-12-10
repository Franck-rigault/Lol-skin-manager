import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..', '..');

// Charge ../.env (à la racine du dépôt) s'il existe ; les variables déjà définies priment.
try {
  process.loadEnvFile(path.resolve(SERVER_ROOT, '..', '.env'));
} catch {
  /* pas de .env : on utilise l'environnement */
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  dataDir: process.env.DATA_DIR ?? path.join(SERVER_ROOT, 'data'),
  dbFile: process.env.DB_FILE ?? path.join(process.env.DATA_DIR ?? path.join(SERVER_ROOT, 'data'), 'app.db'),
  riotApiKey: process.env.RIOT_API_KEY ?? '',
  defaultEurPerRp: Number(process.env.EUR_PER_RP ?? 0.0095),
  /** Source des données de skins (prix, rareté, disponibilité, date de sortie). */
  merakiUrl: 'https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/champions.json',
  /** Données françaises (noms, images) de Community Dragon. */
  cdragonFrBase: 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/fr_fr/v1/',
  merakiMaxAgeMs: 24 * 3600 * 1000,
};
