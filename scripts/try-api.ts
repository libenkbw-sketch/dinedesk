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
import { createTransact } from '../src/db.js';

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: 2 });
const app = buildApp({ db: pool, transact: createTransact(pool) });

const CHECK_NAME = 'API Check';

async function show(
  title: string,
  method: 'GET' | 'POST',
  url: string,
  body?: Record<string, unknown>,
): Promise<unknown> {
  const response = await app.inject({ method, url, ...(body ? { payload: body } : {}) });
  console.log(`\n${title}`);
  console.log(`${method} ${url}  ->  ${response.statusCode}`);
  if (body) console.log(`body sent: ${JSON.stringify(body)}`);

  const text = JSON.stringify(response.json(), null, 2);
  const lines = text.split('\n');
  // Long answers (the menu) are cut so the output stays readable.
  console.log(lines.length > 24 ? [...lines.slice(0, 24), '  ...'].join('\n') : text);
  return response.json();
}

/** Removes bookings left by an earlier run of this script. */
async function cleanUp(): Promise<void> {
  await pool.query('DELETE FROM app.reservation WHERE customer_name = $1', [CHECK_NAME]);
  // Payments first: a payment RESTRICTs deleting its order.
  await pool.query(
    `DELETE FROM app.payment
      WHERE order_id IN (SELECT order_id FROM app.customer_order WHERE notes = $1)`,
    [CHECK_NAME],
  );
  await pool.query('DELETE FROM app.customer_order WHERE notes = $1', [CHECK_NAME]);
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

  console.log('\n===== Part 3: orders and payments =====');
  // Look up what the order needs: a waiter of ADD01 and its most expensive item.
  const setup = await pool.query<{ staff_id: string; item_id: string; price: string }>(
    `SELECT (SELECT s.staff_id FROM app.staff s
              WHERE s.branch_id = b.branch_id AND s.is_active
              ORDER BY s.staff_id LIMIT 1) AS staff_id,
            i.item_id, i.price::text AS price
       FROM app.branch b
       JOIN app.menu_category c ON c.branch_id = b.branch_id
       JOIN app.menu_item i     ON i.category_id = c.category_id AND i.is_available
      WHERE b.code = 'ADD01'
      ORDER BY i.price DESC
      LIMIT 1`,
  );
  const ids = setup.rows[0];
  if (!ids) throw new Error('No staff or menu items for ADD01. Run: npm run db:seed');

  const opened = (await show('16. Open a takeaway order (expect 201)', 'POST', '/api/v1/orders', {
    branchCode: 'ADD01',
    staffId: ids.staff_id,
    orderType: 'takeaway',
    notes: CHECK_NAME,
  })) as { data: { id: string } };
  const orderUrl = `/api/v1/orders/${opened.data.id}`;

  await show('17. Dine-in without a table (expect 400)', 'POST', '/api/v1/orders', {
    branchCode: 'ADD01',
    staffId: ids.staff_id,
    orderType: 'dine_in',
  });
  await show('18. Add 2 of an item (expect 201)', 'POST', `${orderUrl}/items`, {
    itemId: ids.item_id,
    quantity: 2,
  });
  await show('19. Add an item that does not exist (expect 409)', 'POST', `${orderUrl}/items`, {
    itemId: '999999',
    quantity: 1,
  });
  await show('20. Quantity sent as text (expect 400)', 'POST', `${orderUrl}/items`, {
    itemId: ids.item_id,
    quantity: 'two',
  });

  const total = (2 * Number(ids.price)).toFixed(2);
  await show('21. Pay too much (expect 409)', 'POST', `${orderUrl}/payments`, {
    staffId: ids.staff_id,
    amount: (Number(total) + 1).toFixed(2),
    method: 'cash',
  });
  await show('22. Amount sent as a number (expect 400)', 'POST', `${orderUrl}/payments`, {
    staffId: ids.staff_id,
    amount: 100,
    method: 'cash',
  });
  await show('23. Pay part of it in cash (expect 201)', 'POST', `${orderUrl}/payments`, {
    staffId: ids.staff_id,
    amount: '100.00',
    method: 'cash',
  });
  await show('24. Pay the rest by card (expect 201, status paid)', 'POST', `${orderUrl}/payments`, {
    staffId: ids.staff_id,
    amount: (Number(total) - 100).toFixed(2),
    method: 'card',
  });
  await show('25. Pay again after it is paid (expect 409)', 'POST', `${orderUrl}/payments`, {
    staffId: ids.staff_id,
    amount: '1.00',
    method: 'cash',
  });
  await show('26. Read the finished order', 'GET', orderUrl);
  await show('27. An order that does not exist (expect 404)', 'GET', '/api/v1/orders/999999');
} finally {
  await cleanUp();
  await app.close();
  await pool.end();
}
