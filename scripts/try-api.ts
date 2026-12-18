/**
 * Manual check for Phase 8: calls the API the same way a client would and
 * prints each answer. Nothing listens on a port: app.inject() hands the
 * request straight to Fastify.
 *
 * Run: npm run api
 * It can be run again and again: the booking it makes is removed at the end.
 */
import pg from 'pg';
import { buildApp } from '../src/app.js';
import { getDatabaseUrl } from '../src/config.js';

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: 2 });
const app = buildApp({ db: pool });

const CHECK_NAME = 'API Check';

async function show(
  title: string,
  method: 'GET' | 'POST',
  url: string,
  body?: Record<string, unknown>,
): Promise<void> {
  const response = await app.inject({ method, url, ...(body ? { payload: body } : {}) });
  console.log(`\n${title}`);
  console.log(`${method} ${url}  ->  ${response.statusCode}`);
  if (body) console.log(`body sent: ${JSON.stringify(body)}`);

  const text = JSON.stringify(response.json(), null, 2);
  const lines = text.split('\n');
  // Long answers (the menu) are cut so the output stays readable.
  console.log(lines.length > 24 ? [...lines.slice(0, 24), '  ...'].join('\n') : text);
}

/** Removes bookings left by an earlier run of this script. */
async function cleanUp(): Promise<void> {
  await pool.query('DELETE FROM app.reservation WHERE customer_name = $1', [CHECK_NAME]);
}

// The day after tomorrow, so the bookings from the seed (tomorrow) are not in the way.
const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const startsAt = `${day}T19:00:00Z`;
const endsAt = `${day}T21:00:00Z`;

try {
  await cleanUp();

  console.log('===== Part 1: reading =====');
  await show('1. List active branches', 'GET', '/api/v1/branches');
  await show('2. One branch (lower case is accepted)', 'GET', '/api/v1/branches/add01');
  await show('3. The menu of a branch', 'GET', '/api/v1/branches/ADD01/menu');
  await show('4. A branch that does not exist', 'GET', '/api/v1/branches/XXX99');
  await show('5. A code with the wrong shape', 'GET', '/api/v1/branches/hello');
  await show('6. A bad query value', 'GET', '/api/v1/branches?includeInactive=maybe');
  await show('7. A URL that is not part of the API', 'GET', '/api/v1/nothing-here');

  console.log('\n===== Part 2: reservations =====');
  const span = `startsAt=${startsAt}&endsAt=${endsAt}`;
  await show(
    '8. Tables free for 2 people',
    'GET',
    `/api/v1/branches/ADD01/tables/available?partySize=2&${span}`,
  );

  // Find table T1 of ADD01 so the script does not depend on a fixed id.
  const found = await pool.query<{ table_id: string; seats: number }>(
    `SELECT t.table_id, t.seats
       FROM app.dining_table t
       JOIN app.branch b ON b.branch_id = t.branch_id
      WHERE b.code = 'ADD01' AND t.label = 'T1'`,
  );
  const table = found.rows[0];
  if (!table) throw new Error('Table T1 of ADD01 not found. Run: npm run db:seed');

  const booking = {
    tableId: table.table_id,
    customerName: CHECK_NAME,
    customerPhone: '+251 91 000 0000',
    partySize: 2,
    startsAt,
    endsAt,
  };

  await show('9. Book table T1 (expect 201 Created)', 'POST', '/api/v1/reservations', booking);
  await show(
    '10. Book the same table and time again (expect 409)',
    'POST',
    '/api/v1/reservations',
    booking,
  );
  await show('11. Too many people for the table (expect 409)', 'POST', '/api/v1/reservations', {
    ...booking,
    partySize: table.seats + 1,
    startsAt: `${day}T12:00:00Z`,
    endsAt: `${day}T13:00:00Z`,
  });
  await show('12. A table that does not exist (expect 404)', 'POST', '/api/v1/reservations', {
    ...booking,
    tableId: '999999',
  });
  await show('13. A body with several mistakes (expect 400)', 'POST', '/api/v1/reservations', {
    tableId: 5,
    customerName: '   ',
    partySize: 0,
    startsAt: endsAt,
    endsAt: startsAt,
  });
  await show(
    '14. Reservations of the branch for that evening',
    'GET',
    `/api/v1/branches/ADD01/reservations?from=${day}T00:00:00Z&to=${day}T23:59:00Z`,
  );
  await show(
    '15. The table is no longer in the free list',
    'GET',
    `/api/v1/branches/ADD01/tables/available?partySize=2&${span}`,
  );
} finally {
  await cleanUp();
  await app.close();
  await pool.end();
}
