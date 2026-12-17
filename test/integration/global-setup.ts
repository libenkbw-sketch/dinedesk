import { execSync } from 'node:child_process';
import pg from 'pg';
import { getTestDatabaseUrl } from './test-db.js';

/**
 * Runs ONCE before all integration tests:
 * 1. wipes the test database,
 * 2. applies every migration with the real runner.
 * So every test run also proves that the migrations work from an empty database.
 */
export default async function setup(): Promise<void> {
  const url = getTestDatabaseUrl();

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS app CASCADE');
    await client.query('DROP TABLE IF EXISTS public.schema_migrations');
  } finally {
    await client.end();
  }

  execSync('npx tsx scripts/migrate.ts up', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}
