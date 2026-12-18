/**
 * Manual check for orders and payments. Opens a demo order, adds lines, takes
 * payments and prints what happened, so the rules can be checked by eye.
 * Usage: npm run orders -- ADD01
 * Safe to run again: it first removes the demo orders from the last run.
 */
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';
import { createTransact } from '../src/db.js';
import {
  addOrderItem,
  createOrder,
  getOrder,
  recordPayment,
  type Order,
} from '../src/order-repository.js';

const DEMO_NOTE = 'Demo order';

/** Prints "label ........ OK" or "label ........ REFUSED reason". */
function report(label: string, result: { ok: true } | { ok: false; reason: string }): void {
  console.log(`  ${label.padEnd(50)} ${result.ok ? 'OK' : `REFUSED ${result.reason}`}`);
}

function printOrder(order: Order): void {
  const where = order.tableLabel ? `table ${order.tableLabel}` : 'takeaway';
  console.log(`  Order ${order.id} (${order.branchCode}, ${where}) status: ${order.status}`);
  for (const line of order.lines) {
    console.log(
      `    ${String(line.quantity).padStart(2)} x ${line.itemName.padEnd(16)} @ ${line.unitPrice.padStart(8)}   ${line.lineTotal.padStart(9)}`,
    );
    for (const extra of line.modifiers) {
      console.log(`           + ${extra.name.padEnd(18)} ${extra.priceDelta.padStart(6)} each`);
    }
  }
  console.log(`    ${'Subtotal'.padEnd(34)} ${order.subtotal.padStart(9)} ${order.currency}`);
  console.log(`    ${'Paid'.padEnd(34)} ${order.paid.padStart(9)}`);
  console.log(`    ${'Balance'.padEnd(34)} ${order.balance.padStart(9)}`);
}

async function main(branchCode: string | undefined): Promise<void> {
  if (!branchCode) {
    throw new Error('Give a branch code, for example: npm run orders -- ADD01');
  }

  const pool = new pg.Pool({ connectionString: getDatabaseUrl() });
  const transact = createTransact(pool);
  try {
    // Remove the last run. Payments first: they RESTRICT deleting their order.
    await pool.query(
      `DELETE FROM app.payment
        WHERE order_id IN (SELECT order_id FROM app.customer_order WHERE notes = $1)`,
      [DEMO_NOTE],
    );
    await pool.query('DELETE FROM app.customer_order WHERE notes = $1', [DEMO_NOTE]);

    // Look up the ids the demo needs: a branch, one of its waiters, a table,
    // its two most expensive items, and an item from a DIFFERENT branch.
    const setup = await pool.query<{
      branch_id: string;
      staff_id: string | null;
      table_id: string | null;
      other_item_id: string | null;
    }>(
      `SELECT b.branch_id,
              (SELECT s.staff_id FROM app.staff s
                WHERE s.branch_id = b.branch_id ORDER BY s.staff_id LIMIT 1) AS staff_id,
              (SELECT t.table_id FROM app.dining_table t
                WHERE t.branch_id = b.branch_id ORDER BY t.seats DESC LIMIT 1) AS table_id,
              (SELECT i.item_id FROM app.menu_item i
                 JOIN app.menu_category c USING (category_id)
                WHERE c.branch_id <> b.branch_id LIMIT 1) AS other_item_id
         FROM app.branch b
        WHERE b.code = upper($1)`,
      [branchCode],
    );
    const ids = setup.rows[0];
    if (!ids || !ids.staff_id || !ids.table_id || !ids.other_item_id) {
      console.log('Branch, staff, table or menu missing. Run: npm run db:seed');
      return;
    }
    const { branch_id: branchId, staff_id: staffId, table_id: tableId } = ids;

    const menu = await pool.query<{ item_id: string; name: string; modifier_ids: string[] }>(
      `SELECT i.item_id, i.name,
              COALESCE(array_agg(m.modifier_id ORDER BY m.name)
                         FILTER (WHERE m.modifier_id IS NOT NULL), '{}') AS modifier_ids
         FROM app.menu_item i
         JOIN app.menu_category c USING (category_id)
         LEFT JOIN app.menu_item_modifier m USING (item_id)
        WHERE c.branch_id = $1 AND i.is_available
        GROUP BY i.item_id
        ORDER BY count(m.modifier_id) DESC, i.price DESC
        LIMIT 2`,
      [branchId],
    );
    const [main, side] = menu.rows;
    if (!main || !side) {
      console.log('This branch needs at least two menu items. Run: npm run db:seed');
      return;
    }

    console.log('\n1. Opening orders:');
    report(
      'dine-in with no table',
      await createOrder(pool, { branchId, staffId, orderType: 'dine_in', notes: DEMO_NOTE }),
    );
    report(
      'takeaway WITH a table',
      await createOrder(pool, {
        branchId,
        staffId,
        tableId,
        orderType: 'takeaway',
        notes: DEMO_NOTE,
      }),
    );
    report(
      'staff member who does not exist',
      await createOrder(pool, {
        branchId,
        staffId: '999999',
        tableId,
        orderType: 'dine_in',
        notes: DEMO_NOTE,
      }),
    );
    const opened = await createOrder(pool, {
      branchId,
      staffId,
      tableId,
      orderType: 'dine_in',
      notes: DEMO_NOTE,
    });
    report('dine-in at a table', opened);
    if (!opened.ok) return;
    const orderId = opened.value.orderId;

    console.log('\n2. Adding lines:');
    report(
      `2 x ${main.name} with ${main.modifier_ids.length} extra(s)`,
      await addOrderItem(pool, {
        orderId,
        itemId: main.item_id,
        quantity: 2,
        modifierIds: main.modifier_ids,
      }),
    );
    report(
      `1 x ${side.name}`,
      await addOrderItem(pool, { orderId, itemId: side.item_id, quantity: 1 }),
    );
    report('quantity 0', await addOrderItem(pool, { orderId, itemId: side.item_id, quantity: 0 }));
    report(
      'an item from another branch',
      await addOrderItem(pool, { orderId, itemId: ids.other_item_id, quantity: 1 }),
    );
    report(
      `${side.name} with an extra that belongs to ${main.name}`,
      await addOrderItem(pool, {
        orderId,
        itemId: side.item_id,
        quantity: 1,
        modifierIds: main.modifier_ids.length > 0 ? main.modifier_ids : ['999999'],
      }),
    );
    report(
      'a line on an order that does not exist',
      await addOrderItem(pool, { orderId: '999999', itemId: side.item_id, quantity: 1 }),
    );

    console.log('\n3. The order now:');
    const order = await getOrder(pool, orderId);
    if (!order) return;
    printOrder(order);

    console.log(
      `\n4. The menu price of ${side.name} goes up by 15.00. The order keeps the old price:`,
    );
    await pool.query('UPDATE app.menu_item SET price = price + 15 WHERE item_id = $1', [
      side.item_id,
    ]);
    const afterPriceChange = await getOrder(pool, orderId);
    const sideLine = afterPriceChange?.lines.find((l) => l.itemName === side.name);
    const menuPrice = await pool.query<{ price: string }>(
      'SELECT price FROM app.menu_item WHERE item_id = $1',
      [side.item_id],
    );
    console.log(
      `  menu now: ${menuPrice.rows[0]?.price}   order line: ${sideLine?.unitPrice}   subtotal: ${afterPriceChange?.subtotal}`,
    );
    await pool.query('UPDATE app.menu_item SET price = price - 15 WHERE item_id = $1', [
      side.item_id,
    ]);

    console.log('\n5. Paying:');
    // The amounts come from the database as text. Half is worked out IN SQL, not in JavaScript.
    const half = await pool.query<{ amount: string }>(
      'SELECT round(balance / 2, 2)::text AS amount FROM app.order_total WHERE order_id = $1',
      [orderId],
    );
    const firstAmount = half.rows[0]!.amount;
    report(
      'amount "abc"',
      await recordPayment(transact, { orderId, staffId, amount: 'abc', method: 'cash' }),
    );
    report(
      'amount "0"',
      await recordPayment(transact, { orderId, staffId, amount: '0', method: 'cash' }),
    );
    const first = await recordPayment(transact, {
      orderId,
      staffId,
      amount: firstAmount,
      method: 'cash',
    });
    report(`${firstAmount} in cash (half the bill)`, first);
    if (first.ok)
      console.log(`      balance: ${first.value.balance}   status: ${first.value.status}`);
    report(
      '99999999 by card (more than is owed)',
      await recordPayment(transact, { orderId, staffId, amount: '99999999', method: 'card' }),
    );
    const rest = first.ok ? first.value.balance : '0';
    const second = await recordPayment(transact, {
      orderId,
      staffId,
      amount: rest,
      method: 'card',
    });
    report(`${rest} by card (the rest)`, second);
    if (second.ok)
      console.log(`      balance: ${second.value.balance}   status: ${second.value.status}`);
    report(
      '1.00 more after it is paid',
      await recordPayment(transact, { orderId, staffId, amount: '1.00', method: 'cash' }),
    );
    report(
      'a new line after it is paid',
      await addOrderItem(pool, { orderId, itemId: side.item_id, quantity: 1 }),
    );

    console.log('\n6. The finished order:');
    const finished = await getOrder(pool, orderId);
    if (finished) printOrder(finished);
  } finally {
    await pool.end();
  }
}

main(process.argv[2]).catch((err: unknown) => {
  console.error(`Error: ${(err as Error).message}`);
  process.exitCode = 1;
});
