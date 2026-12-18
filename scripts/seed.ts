/**
 * Loads development data from seeds/dev.sql.  Usage: npm run db:seed
 * Refuses to run when NODE_ENV=production, because the seed empties tables first.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';

/** Counts the rows of a table, or returns undefined when the table does not exist yet. */
async function countRows(client: pg.Client, table: string): Promise<number | undefined> {
  const exists = await client.query<{ found: boolean }>(
    'SELECT to_regclass($1) IS NOT NULL AS found',
    [table],
  );
  if (!exists.rows[0]?.found) return undefined;
  // The table name comes from the fixed list below, never from outside input.
  const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0]?.n;
}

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

    console.log('Seeded:');
    for (const table of [
      'app.branch',
      'app.staff',
      'app.menu_category',
      'app.menu_item',
      'app.menu_item_modifier',
      'app.dining_table',
    ]) {
      const n = await countRows(client, table);
      console.log(`  ${table.padEnd(26)} ${n === undefined ? 'not created yet' : n}`);
    }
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
