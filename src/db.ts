import type { Pool } from 'pg';

/**
 * The database interface the application code depends on.
 * A pg.Pool fits it, a pg.Client fits it, and so does a client inside a transaction.
 */
export interface Db {
  query<Row extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>;
}

/**
 * Runs a piece of work inside ONE database transaction and returns its result.
 * The work receives "tx": a Db whose queries all belong to that transaction.
 * Everything the work does is saved together, or nothing is.
 */
export type Transact = <Result>(work: (tx: Db) => Promise<Result>) => Promise<Result>;

/**
 * Builds a Transact for a connection pool.
 *
 * Why not just call pool.query('BEGIN')? A pool hands each query to whichever
 * connection is free, so BEGIN, the work and COMMIT could land on three
 * different connections. A transaction lives on ONE connection, so we borrow
 * one, use it for everything, and give it back at the end.
 */
export function createTransact(pool: Pool): Transact {
  return async (work) => {
    const client = await pool.connect(); // borrow one connection
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT'); // make every change permanent, together
      return result;
    } catch (err) {
      await client.query('ROLLBACK'); // undo every change made since BEGIN
      throw err;
    } finally {
      client.release(); // always give the connection back, success or failure
    }
  };
}
