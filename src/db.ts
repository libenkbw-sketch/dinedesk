/**
 * The database interface the application code depends on.
 * A pg.Pool fits it, a pg.Client fits it, and so does a client inside a test transaction.
 */
export interface Db {
  query<Row extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>;
}
