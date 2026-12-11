/**
 * DineDesk migration runner.
 *
 *   npm run db:migrate   apply every migration that hasn't run yet
 *   npm run db:status    list migrations and whether each one is applied
 *
 * Rules it enforces:
 * - Files in migrations/ are named NNNN_description.sql and run in number order.
 * - Each migration runs inside a transaction: it applies completely or not at all.
 * - A migration that was already applied must never be edited (checked with a SHA-256 checksum).
 * - Only one runner at a time (Postgres advisory lock), even if two deploys start together.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../migrations');
const FILE_PATTERN = /^(\d{4})_[a-z0-9_]+\.sql$/;
const LOCK_ID = 727001; // any fixed number; every runner must use the same one

interface Migration {
  version: string;
  name: string;
  sql: string;
  checksum: string;
}

async function loadMigrations(): Promise<Migration[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const migrations: Migration[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    const match = FILE_PATTERN.exec(file);
    if (!match)
      throw new Error(`Bad migration file name "${file}" (expected NNNN_description.sql)`);
    const version = match[1]!;
    if (seen.has(version)) throw new Error(`Two migrations share version ${version}`);
    seen.add(version);

    // Normalise Windows line endings so the checksum is the same on every OS.
    const sql = (await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
    const checksum = createHash('sha256').update(sql).digest('hex');
    migrations.push({ version, name: file, sql, checksum });
  }
  return migrations;
}

async function main(command: string): Promise<void> {
  const client = new pg.Client({ connectionString: getDatabaseUrl() });
  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version    text PRIMARY KEY,
        name       text NOT NULL,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);

    const { rows } = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM public.schema_migrations',
    );
    const applied = new Map(rows.map((r) => [r.version, r.checksum]));
    const migrations = await loadMigrations();

    if (command === 'status') {
      for (const m of migrations) {
        const sum = applied.get(m.version);
        const state = !sum ? 'pending' : sum === m.checksum ? 'applied' : 'CHANGED AFTER APPLY';
        console.log(`${state.padEnd(20)} ${m.name}`);
      }
      return;
    }

    let count = 0;
    for (const m of migrations) {
      const appliedChecksum = applied.get(m.version);
      if (appliedChecksum) {
        if (appliedChecksum !== m.checksum) {
          throw new Error(
            `${m.name} was edited after it was applied. Never edit an applied migration: add a new one.`,
          );
        }
        continue;
      }

      console.log(`Applying ${m.name}`);
      await client.query('BEGIN');
      try {
        await client.query(m.sql);
        await client.query(
          'INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [m.version, m.name, m.checksum],
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`${m.name} failed and was rolled back: ${(err as Error).message}`, {
          cause: err,
        });
      }
      count++;
    }
    console.log(count > 0 ? `Applied ${count} migration(s).` : 'Database is up to date.');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
}

main(process.argv[2] ?? 'up').catch((err: unknown) => {
  console.error(`Migration error: ${(err as Error).message}`);
  process.exitCode = 1;
});
