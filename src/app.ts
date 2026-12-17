import Fastify, { type FastifyServerOptions } from 'fastify';

/** The only thing the app needs from a database: the ability to run a query. */
export interface Queryable {
  query: (sql: string) => Promise<unknown>;
}

export interface AppOptions extends FastifyServerOptions {
  db?: Queryable;
}

/**
 * Builds the Fastify app with all routes registered, without starting it.
 * Tests call this and use app.inject(); server.ts calls it and then listen().
 */

export function buildApp({ db, ...fastifyOptions }: AppOptions = {}) {
  const app = Fastify(fastifyOptions);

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

  return app;
}
