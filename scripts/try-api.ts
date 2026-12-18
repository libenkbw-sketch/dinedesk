/**
 * Manual check for Phase 8: calls the API the same way a client would and
 * prints each answer. Nothing listens on a port: app.inject() hands the
 * request straight to Fastify.
 *
 * Run: npm run api
 */
import pg from 'pg';
import { buildApp } from '../src/app.js';
import { getDatabaseUrl } from '../src/config.js';

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: 2 });
const app = buildApp({ db: pool });

async function show(title: string, method: 'GET' | 'POST', url: string): Promise<void> {
  const response = await app.inject({ method, url });
  console.log(`\n${title}`);
  console.log(`${method} ${url}  ->  ${response.statusCode}`);

  const text = JSON.stringify(response.json(), null, 2);
  const lines = text.split('\n');
  // Long answers (the menu) are cut so the output stays readable.
  console.log(lines.length > 24 ? [...lines.slice(0, 24), '  ...'].join('\n') : text);
}

try {
  await show('1. List active branches', 'GET', '/api/v1/branches');
  await show('2. One branch (lower case is accepted)', 'GET', '/api/v1/branches/add01');
  await show('3. The menu of a branch', 'GET', '/api/v1/branches/ADD01/menu');
  await show('4. A branch that does not exist', 'GET', '/api/v1/branches/XXX99');
  await show('5. A code with the wrong shape', 'GET', '/api/v1/branches/hello');
  await show('6. A bad query value', 'GET', '/api/v1/branches?includeInactive=maybe');
  await show('7. A URL that is not part of the API', 'GET', '/api/v1/nothing-here');
} finally {
  await app.close();
  await pool.end();
}
