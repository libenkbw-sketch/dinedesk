import { existsSync } from 'node:fs';

/**
 * Returns the connection string of the TEST database.
 * Refuses any database whose name does not end in "_test", because the
 * integration tests wipe the schema before they run.
 */
export function getTestDatabaseUrl(): string {
  // Vitest does not load .env by itself; in CI the variable is set by the workflow.
  if (process.env.TEST_DATABASE_URL === undefined && existsSync('.env')) {
    process.loadEnvFile('.env');
  }

  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set. Add it to .env (see .env.example).');
  }

  const databaseName = new URL(url).pathname.slice(1);
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Refusing to run integration tests against "${databaseName}": the name must end in _test.`,
    );
  }
  return url;
}
