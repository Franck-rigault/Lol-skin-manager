import Fastify from 'fastify';
import cors from '@fastify/cors';
import { ZodError } from 'zod';
import type { Db } from './db.js';
import { catalogRoutes } from './routes/catalog.js';
import { accountRoutes } from './routes/accounts.js';
import { matchRoutes } from './routes/matches.js';
import { RiotClient, type RiotApi } from './services/riot.js';
import { config } from './lib/config.js';

export async function buildApp(db: Db, riot: RiotApi = new RiotClient(config.riotApiKey)) {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });
  await app.register(cors, { origin: true });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'Requête invalide', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    }
    app.log.error(err);
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: status === 500 ? 'Erreur interne' : (err as Error).message });
  });

  app.get('/api/health', async () => ({ ok: true }));
  catalogRoutes(app, db);
  accountRoutes(app, db);
  matchRoutes(app, db, riot);
  return app;
}
