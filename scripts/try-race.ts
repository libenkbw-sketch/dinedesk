/**
 * Manual check for Phase 9: what happens when several payments for the SAME
 * order arrive at the same moment?
 *
 * It opens an order worth one item, then sends 5 payments for the full amount
 * all at once. Only ONE may be accepted. Any more means the customer was
 * charged more than once.
 *
 * Run: npm run race
 * Safe to run again: it removes its own order first.
 */
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';
import { createTransact } from '../src/db.js';
import { addOrderItem, createOrder, getOrder, recordPayment } from '../src/order-repository.js';

const DEMO_NOTE = 'Race check';
const ATTEMPTS = 5;

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: 10 });
const transact = createTransact(pool);

try {
  // Remove the last run. Payments first: they RESTRICT deleting their order.
  await pool.query(
    `DELETE FROM app.payment
      WHERE order_id IN (SELECT order_id FROM app.customer_order WHERE notes = $1)`,
    [DEMO_NOTE],
  );
  await pool.query('DELETE FROM app.customer_order WHERE notes = $1', [DEMO_NOTE]);

  // A branch, one of its staff, and one item on its menu.
  const setup = await pool.query<{ branch_id: string; staff_id: string; item_id: string }>(
    `SELECT b.branch_id,
            (SELECT s.staff_id FROM app.staff s
              WHERE s.branch_id = b.branch_id AND s.is_active
              ORDER BY s.staff_id LIMIT 1) AS staff_id,
            i.item_id
       FROM app.branch b
       JOIN app.menu_category c ON c.branch_id = b.branch_id
       JOIN app.menu_item i     ON i.category_id = c.category_id AND i.is_available
      WHERE b.code = 'ADD01'
      ORDER BY i.price DESC
      LIMIT 1`,
  );
  const ids = setup.rows[0];
  if (!ids) throw new Error('No data for ADD01. Run: npm run db:seed');

  const opened = await createOrder(pool, {
    branchId: ids.branch_id,
    staffId: ids.staff_id,
    orderType: 'takeaway',
    notes: DEMO_NOTE,
  });
  if (!opened.ok) throw new Error(`Could not open the order: ${opened.reason}`);
  const orderId = opened.value.orderId;

  const added = await addOrderItem(pool, { orderId, itemId: ids.item_id, quantity: 1 });
  if (!added.ok) throw new Error(`Could not add the item: ${added.reason}`);

  const before = await getOrder(pool, orderId);
  if (!before) throw new Error('The order disappeared');
  // Open all the connections first, so the payments below start together
  // instead of one after another while connections are still being opened.
  await Promise.all(Array.from({ length: ATTEMPTS }, () => pool.query('SELECT pg_sleep(0.05)')));

  console.log(`Order ${orderId}: subtotal ${before.subtotal} ${before.currency}`);
  console.log(`Sending ${ATTEMPTS} payments of ${before.subtotal} at the same moment...\n`);

  // Promise.all starts every payment before waiting for any of them,
  // so they really do run at the same time on separate connections.
  const results = await Promise.all(
    Array.from({ length: ATTEMPTS }, () =>
      recordPayment(transact, {
        orderId,
        staffId: ids.staff_id,
        amount: before.subtotal,
        method: 'card',
      }),
    ),
  );

  results.forEach((result, index) => {
    console.log(`  payment ${index + 1}: ${result.ok ? 'ACCEPTED' : `refused (${result.reason})`}`);
  });

  const after = await getOrder(pool, orderId);
  if (!after) throw new Error('The order disappeared');
  const accepted = results.filter((result) => result.ok).length;

  console.log(`\nAccepted: ${accepted} of ${ATTEMPTS}`);
  console.log(`Subtotal ${after.subtotal}   Paid ${after.paid}   Balance ${after.balance}`);
  console.log(
    accepted === 1 && after.balance === '0.00'
      ? '\nCORRECT: the customer was charged exactly once.'
      : '\nBUG: the customer was charged more than once.',
  );
} finally {
  await pool.end();
}
