import type { Db, Transact } from './db.js';

export type OrderType = 'dine_in' | 'takeaway';
export type PaymentMethod = 'cash' | 'card' | 'mobile';

export interface OrderLine {
  id: string;
  itemName: string;
  quantity: number;
  /** Money as text, e.g. "450.00". */
  unitPrice: string;
  modifiers: { name: string; priceDelta: string }[];
  /** quantity x (unit price + extras), calculated by the database. */
  lineTotal: string;
}

export interface Order {
  id: string;
  branchCode: string;
  currency: string;
  orderType: OrderType;
  status: string;
  tableLabel: string | null;
  openedAt: Date;
  lines: OrderLine[];
  subtotal: string;
  paid: string;
  balance: string;
}

/** Either success with a value, or an expected refusal with a reason. */
export type Outcome<Value, Reason extends string> =
  { ok: true; value: Value } | { ok: false; reason: Reason };

export type CreateOrderRefusal = 'table_required' | 'table_not_allowed' | 'invalid_reference';
export type AddItemRefusal =
  | 'invalid_quantity'
  | 'order_not_found'
  | 'order_not_open'
  | 'item_unavailable'
  | 'modifier_invalid';
export type PaymentRefusal =
  'invalid_amount' | 'order_not_found' | 'order_closed' | 'overpayment' | 'invalid_reference';

const FOREIGN_KEY_VIOLATION = '23503';
// Money typed by a person: digits, optionally a dot and one or two decimals. "12", "12.5", "12.50".
const MONEY_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

function pgErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return undefined;
}

/**
 * Opens a new, empty order. The branch, the staff member and (for dine-in) the
 * table must all belong together; the INSERT ... SELECT only produces a row when they do.
 */
export async function createOrder(
  db: Db,
  input: {
    branchId: string;
    staffId: string;
    orderType: OrderType;
    tableId?: string;
    notes?: string;
  },
): Promise<Outcome<{ orderId: string }, CreateOrderRefusal>> {
  if (input.orderType === 'dine_in' && input.tableId === undefined) {
    return { ok: false, reason: 'table_required' };
  }
  if (input.orderType === 'takeaway' && input.tableId !== undefined) {
    return { ok: false, reason: 'table_not_allowed' };
  }

  const { rows } = await db.query<{ order_id: string }>(
    `INSERT INTO app.customer_order (branch_id, table_id, opened_by_staff_id, order_type, notes)
     SELECT b.branch_id, t.table_id, s.staff_id, $4, $5
       FROM app.branch b
       JOIN app.staff s
         ON s.staff_id = $2 AND s.branch_id = b.branch_id AND s.is_active
       LEFT JOIN app.dining_table t
         ON t.table_id = $3 AND t.branch_id = b.branch_id AND t.is_active
      WHERE b.branch_id = $1
        AND b.is_active
        AND ($3::bigint IS NULL OR t.table_id IS NOT NULL)
     RETURNING order_id`,
    [input.branchId, input.staffId, input.tableId ?? null, input.orderType, input.notes ?? null],
  );

  const row = rows[0];
  if (!row) return { ok: false, reason: 'invalid_reference' };
  return { ok: true, value: { orderId: row.order_id } };
}

/**
 * Adds one line to an open order, copying the item's name and price (and each
 * chosen extra's name and price) from the menu AS THEY ARE NOW.
 * The line and its extras are written by ONE statement, so either all of it is
 * saved or none of it.
 */
export async function addOrderItem(
  db: Db,
  input: {
    orderId: string;
    itemId: string;
    quantity: number;
    modifierIds?: string[];
    notes?: string;
  },
): Promise<Outcome<{ orderItemId: string }, AddItemRefusal>> {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 99) {
    return { ok: false, reason: 'invalid_quantity' };
  }
  // A Set removes duplicates: asking for the same extra twice counts once.
  const modifierIds = [...new Set(input.modifierIds ?? [])];

  // Every requested extra must belong to THIS item.
  if (modifierIds.length > 0) {
    const found = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM app.menu_item_modifier
        WHERE item_id = $1 AND modifier_id = ANY($2::bigint[])`,
      [input.itemId, modifierIds],
    );
    if (found.rows[0]?.n !== modifierIds.length) return { ok: false, reason: 'modifier_invalid' };
  }

  const { rows } = await db.query<{ order_item_id: string }>(
    `WITH new_line AS (
       INSERT INTO app.order_item (order_id, item_id, item_name, unit_price, quantity, notes)
       SELECT o.order_id, i.item_id, i.name, i.price, $3, $4
         FROM app.customer_order o
         JOIN app.menu_item i     ON i.item_id = $2 AND i.is_available
         JOIN app.menu_category c ON c.category_id = i.category_id
                                 AND c.branch_id = o.branch_id
                                 AND c.is_active
        WHERE o.order_id = $1 AND o.status = 'open'
       RETURNING order_item_id
     ),
     new_extras AS (
       INSERT INTO app.order_item_modifier (order_item_id, modifier_id, modifier_name, price_delta)
       SELECT n.order_item_id, m.modifier_id, m.name, m.price_delta
         FROM new_line n
         JOIN app.menu_item_modifier m
           ON m.item_id = $2 AND m.modifier_id = ANY($5::bigint[])
     )
     SELECT order_item_id FROM new_line`,
    [input.orderId, input.itemId, input.quantity, input.notes ?? null, modifierIds],
  );

  const row = rows[0];
  if (row) return { ok: true, value: { orderItemId: row.order_item_id } };

  // Nothing was inserted. Find out why, so the caller can explain it.
  const order = await db.query<{ status: string }>(
    'SELECT status FROM app.customer_order WHERE order_id = $1',
    [input.orderId],
  );
  const status = order.rows[0]?.status;
  if (status === undefined) return { ok: false, reason: 'order_not_found' };
  if (status !== 'open') return { ok: false, reason: 'order_not_open' };
  return { ok: false, reason: 'item_unavailable' };
}

interface OrderHeaderRow extends Record<string, unknown> {
  order_id: string;
  branch_code: string;
  currency: string;
  order_type: OrderType;
  status: string;
  table_label: string | null;
  opened_at: Date;
  subtotal: string;
  paid: string;
  balance: string;
}

interface OrderLineRow extends Record<string, unknown> {
  order_item_id: string;
  item_name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
  modifier_name: string | null;
  price_delta: string | null;
}

/** Loads one order with its lines, extras and totals. Undefined when it does not exist. */
export async function getOrder(db: Db, orderId: string): Promise<Order | undefined> {
  const header = await db.query<OrderHeaderRow>(
    `SELECT o.order_id, b.code AS branch_code, b.currency, o.order_type, o.status,
            t.label AS table_label, o.opened_at,
            tot.subtotal, tot.paid, tot.balance
       FROM app.customer_order o
       JOIN app.branch b           ON b.branch_id = o.branch_id
       JOIN app.order_total tot    ON tot.order_id = o.order_id
       LEFT JOIN app.dining_table t ON t.table_id = o.table_id
      WHERE o.order_id = $1`,
    [orderId],
  );
  const head = header.rows[0];
  if (!head) return undefined;

  const { rows } = await db.query<OrderLineRow>(
    `SELECT oi.order_item_id, oi.item_name, oi.quantity, oi.unit_price,
            (oi.quantity * (oi.unit_price + COALESCE(
               (SELECT sum(x.price_delta)
                  FROM app.order_item_modifier x
                 WHERE x.order_item_id = oi.order_item_id), 0)))::numeric(12,2) AS line_total,
            m.modifier_name, m.price_delta
       FROM app.order_item oi
       LEFT JOIN app.order_item_modifier m ON m.order_item_id = oi.order_item_id
      WHERE oi.order_id = $1
      ORDER BY oi.order_item_id, m.modifier_name`,
    [orderId],
  );

  // Same grouping idea as the menu: one flat row per (line, extra).
  const lines = new Map<string, OrderLine>();
  for (const row of rows) {
    let line = lines.get(row.order_item_id);
    if (!line) {
      line = {
        id: row.order_item_id,
        itemName: row.item_name,
        quantity: row.quantity,
        unitPrice: row.unit_price,
        modifiers: [],
        lineTotal: row.line_total,
      };
      lines.set(row.order_item_id, line);
    }
    if (row.modifier_name !== null && row.price_delta !== null) {
      line.modifiers.push({ name: row.modifier_name, priceDelta: row.price_delta });
    }
  }

  return {
    id: head.order_id,
    branchCode: head.branch_code,
    currency: head.currency,
    orderType: head.order_type,
    status: head.status,
    tableLabel: head.table_label,
    openedAt: head.opened_at,
    lines: [...lines.values()],
    subtotal: head.subtotal,
    paid: head.paid,
    balance: head.balance,
  };
}

/**
 * Records money received for an order. Refuses to take more than is owed.
 * When the balance reaches zero the order is marked paid.
 *
 * Runs in ONE transaction that first LOCKS the order row. Two payments for the
 * same order therefore go one after the other, never at the same time, and the
 * second one sees the money the first one recorded. Payments for different
 * orders do not wait for each other.
 */
export async function recordPayment(
  transact: Transact,
  input: { orderId: string; staffId: string; amount: string; method: PaymentMethod },
): Promise<Outcome<{ paymentId: string; balance: string; status: string }, PaymentRefusal>> {
  if (!MONEY_PATTERN.test(input.amount) || Number(input.amount) === 0) {
    return { ok: false, reason: 'invalid_amount' };
  }

  try {
    return await transact(async (tx) => {
      // 1. Lock the order. FOR UPDATE means: "I am about to change things that
      //    depend on this row; anyone else asking for the same lock must wait
      //    until my transaction ends."
      const locked = await tx.query<{ status: string }>(
        'SELECT status FROM app.customer_order WHERE order_id = $1 FOR UPDATE',
        [input.orderId],
      );
      const status = locked.rows[0]?.status;
      if (status === undefined) return { ok: false, reason: 'order_not_found' };
      if (status === 'paid' || status === 'cancelled') return { ok: false, reason: 'order_closed' };

      // 2. Now that nobody else can pay this order, the balance we read is the
      //    real one. The database does the comparison, so money never becomes
      //    a JavaScript number.
      const owed = await tx.query<{ fits: boolean }>(
        `SELECT $2::numeric <= balance AS fits
           FROM app.order_total
          WHERE order_id = $1`,
        [input.orderId, input.amount],
      );
      if (!owed.rows[0]?.fits) return { ok: false, reason: 'overpayment' };

      // 3. Record the payment.
      const paid = await tx.query<{ payment_id: string }>(
        `INSERT INTO app.payment (order_id, recorded_by_staff_id, method, amount)
         VALUES ($1, $2, $3, $4::numeric)
         RETURNING payment_id`,
        [input.orderId, input.staffId, input.method, input.amount],
      );

      // 4. Nothing left to pay? Close the order. Then report where things stand.
      const after = await tx.query<{ status: string; balance: string }>(
        `WITH closed AS (
           UPDATE app.customer_order o
              SET status = 'paid', closed_at = now()
             FROM app.order_total tot
            WHERE o.order_id = $1
              AND tot.order_id = o.order_id
              AND tot.balance = 0
           RETURNING o.order_id
         )
         SELECT CASE WHEN EXISTS (SELECT 1 FROM closed) THEN 'paid' ELSE o.status END AS status,
                tot.balance
           FROM app.customer_order o
           JOIN app.order_total tot ON tot.order_id = o.order_id
          WHERE o.order_id = $1`,
        [input.orderId],
      );
      const state = after.rows[0]!;
      return {
        ok: true,
        value: {
          paymentId: paid.rows[0]!.payment_id,
          balance: state.balance,
          status: state.status,
        },
      };
    });
  } catch (err) {
    // The staff id points at nobody. The transaction was rolled back already.
    if (pgErrorCode(err) === FOREIGN_KEY_VIOLATION) {
      return { ok: false, reason: 'invalid_reference' };
    }
    throw err;
  }
}
