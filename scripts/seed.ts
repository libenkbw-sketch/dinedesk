/**
 * Loads development data from seeds/dev.sql.  Usage: npm run db:seed
 * Refuses to run when NODE_ENV=production, because the seed empties tables first.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed a production database.');
  }
  const sql = await readFile(path.resolve(import.meta.dirname, '../seeds/dev.sql'), 'utf8');
  const client = new pg.Client({ connectionString: getDatabaseUrl() });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    const { rows } = await client.query<{ branches: string; staff: string }>(
      'SELECT (SELECT count(*) FROM app.branch) AS branches, (SELECT count(*) FROM app.staff) AS staff',
    );
    console.log(`Seeded ${rows[0]!.branches} branches and ${rows[0]!.staff} staff.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(`Seed error: ${(err as Error).message}`);
  process.exitCode = 1;
});
