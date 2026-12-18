import pg from 'pg';
import { buildApp } from './app.js';
import { getDatabaseUrl, getPort } from './config.js';
import { createTransact } from './db.js';

// A pool keeps a few open connections and lends them out per query.
const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: 10 });

const app = buildApp({ logger: true, db: pool, transact: createTransact(pool) });

// When the app closes, close the database connections too.
app.addHook('onClose', async () => {
  await pool.end();
});

// Graceful shutdown: finish in-flight requests, then exit.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, 'shutting down');
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}

await app.listen({ port: getPort(), host: '0.0.0.0' });
