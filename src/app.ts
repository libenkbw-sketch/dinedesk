import Fastify, { type FastifyServerOptions } from 'fastify';
import type { Db, Transact } from './db.js';
import { registerErrorHandling } from './errors.js';
import { branchRoutes } from './routes/branch-routes.js';
import { orderRoutes } from './routes/order-routes.js';
import { reservationRoutes } from './routes/reservation-routes.js';

/** Kept so older code that imports "Queryable" still compiles. Use Db in new code. */
export type Queryable = Db;

export interface AppOptions extends FastifyServerOptions {
  /** Runs single queries. Without it only /health and /ready exist. */
  db?: Db;
  /** Runs several queries as one transaction. The API routes need it. */
  transact?: Transact;
}

/**
 * Builds the Fastify app with all routes registered, without starting it.
 * Tests call this and use app.inject(); server.ts calls it and then listen().
 */
export function buildApp({ db, transact, ...fastifyOptions }: AppOptions = {}) {
  const app = Fastify(fastifyOptions);

  // One place decides what every error response looks like.
  registerErrorHandling(app);

  // Liveness: is the process up? Never touches the database.
  app.get('/health', async () => ({ status: 'ok' }));

  // Readiness: can the app do real work right now? Checks the database.
  app.get('/ready', async (_request, reply) => {
    if (!db) {
      return reply.code(503).send({ status: 'not_ready', database: 'not_configured' });
    }
    try {
      await db.query('SELECT 1');
      return { status: 'ready', database: 'up' };
    } catch (err) {
      app.log.error({ err }, 'readiness check failed');
      return reply.code(503).send({ status: 'not_ready', database: 'down' });
    }
  });

  // The API itself needs a database. Every API route lives under /api/v1.
  if (db && transact) {
    app.register(branchRoutes(db), { prefix: '/api/v1' });
    app.register(reservationRoutes(db), { prefix: '/api/v1' });
    app.register(orderRoutes(db, transact), { prefix: '/api/v1' });
  }

  return app;
}
