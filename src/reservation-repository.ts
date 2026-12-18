import type { Db } from './db.js';

export interface AvailableTable {
  id: string;
  label: string;
  seats: number;
}

export interface Reservation {
  id: string;
  tableId: string;
  tableLabel: string;
  customerName: string;
  customerPhone: string;
  partySize: number;
  startsAt: Date;
  endsAt: Date;
  status: string;
}

export interface NewReservation {
  tableId: string;
  customerName: string;
  customerPhone: string;
  partySize: number;
  startsAt: Date;
  endsAt: Date;
}

/** Why a reservation could not be made. Each one is an expected, everyday outcome. */
export type ReservationRefusal =
  'invalid_time' | 'table_not_found' | 'table_too_small' | 'table_taken';

export type CreateReservationResult =
  { ok: true; reservation: Reservation } | { ok: false; reason: ReservationRefusal };

interface ReservationRow extends Record<string, unknown> {
  reservation_id: string;
  table_id: string;
  table_label: string;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  starts_at: Date;
  ends_at: Date;
  status: string;
}

// PostgreSQL error codes (SQLSTATE) this module turns into ordinary results.
const EXCLUSION_VIOLATION = '23P01';
const CHECK_VIOLATION = '23514';

/** Reads the SQLSTATE code from an error thrown by the pg driver, if it has one. */
function pgErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return undefined;
}

function toReservation(row: ReservationRow): Reservation {
  return {
    id: row.reservation_id,
    tableId: row.table_id,
    tableLabel: row.table_label,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    partySize: row.party_size,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
  };
}

/**
 * Lists the tables of a branch that are free for the whole time span and big
 * enough for the party. Smallest suitable table first.
 */
export async function findAvailableTables(
  db: Db,
  search: { branchCode: string; partySize: number; startsAt: Date; endsAt: Date },
): Promise<AvailableTable[]> {
  const { rows } = await db.query<{ table_id: string; label: string; seats: number }>(
    `SELECT t.table_id, t.label, t.seats
       FROM app.dining_table t
       JOIN app.branch b ON b.branch_id = t.branch_id
      WHERE b.code = upper($1)
        AND b.is_active
        AND t.is_active
        AND t.seats >= $2
        AND NOT EXISTS (
              SELECT 1
                FROM app.reservation r
               WHERE r.table_id = t.table_id
                 AND r.status IN ('booked', 'seated')
                 AND r.during && tstzrange($3::timestamptz, $4::timestamptz, '[)')
            )
      ORDER BY t.seats, t.label`,
    [search.branchCode, search.partySize, search.startsAt, search.endsAt],
  );
  return rows.map((row) => ({ id: row.table_id, label: row.label, seats: row.seats }));
}

/**
 * Books a table. Never throws for the everyday refusals (table taken, too small,
 * bad times): it returns { ok: false, reason }. The database, not this function,
 * is what guarantees that two people cannot book the same table at once.
 */
export async function createReservation(
  db: Db,
  input: NewReservation,
): Promise<CreateReservationResult> {
  if (!(input.startsAt < input.endsAt)) {
    return { ok: false, reason: 'invalid_time' };
  }

  // A rule that spans two tables (party size vs. the table's seats) cannot be a
  // CHECK constraint, so the application checks it.
  const tables = await db.query<{ seats: number }>(
    'SELECT seats FROM app.dining_table WHERE table_id = $1 AND is_active',
    [input.tableId],
  );
  const table = tables.rows[0];
  if (!table) return { ok: false, reason: 'table_not_found' };
  if (table.seats < input.partySize) return { ok: false, reason: 'table_too_small' };

  try {
    const { rows } = await db.query<ReservationRow>(
      `WITH created AS (
         INSERT INTO app.reservation (table_id, customer_name, customer_phone, party_size, during)
         VALUES ($1, $2, $3, $4, tstzrange($5::timestamptz, $6::timestamptz, '[)'))
         RETURNING *
       )
       SELECT c.reservation_id, c.table_id, t.label AS table_label,
              c.customer_name, c.customer_phone, c.party_size,
              lower(c.during) AS starts_at, upper(c.during) AS ends_at, c.status
         FROM created c
         JOIN app.dining_table t ON t.table_id = c.table_id`,
      [
        input.tableId,
        input.customerName,
        input.customerPhone,
        input.partySize,
        input.startsAt,
        input.endsAt,
      ],
    );
    return { ok: true, reservation: toReservation(rows[0]!) };
  } catch (err) {
    const code = pgErrorCode(err);
    if (code === EXCLUSION_VIOLATION) return { ok: false, reason: 'table_taken' };
    if (code === CHECK_VIOLATION) return { ok: false, reason: 'invalid_time' };
    throw err; // anything else is a real problem: let it surface
  }
}

/** Lists a branch's reservations that overlap the given time span, earliest first. */
export async function listReservations(
  db: Db,
  search: { branchCode: string; from: Date; to: Date },
): Promise<Reservation[]> {
  const { rows } = await db.query<ReservationRow>(
    `SELECT r.reservation_id, r.table_id, t.label AS table_label,
            r.customer_name, r.customer_phone, r.party_size,
            lower(r.during) AS starts_at, upper(r.during) AS ends_at, r.status
       FROM app.reservation r
       JOIN app.dining_table t ON t.table_id = r.table_id
       JOIN app.branch b       ON b.branch_id = t.branch_id
      WHERE b.code = upper($1)
        AND r.during && tstzrange($2::timestamptz, $3::timestamptz, '[)')
      ORDER BY lower(r.during), t.label`,
    [search.branchCode, search.from, search.to],
  );
  return rows.map(toReservation);
}
