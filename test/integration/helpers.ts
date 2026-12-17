import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { getTestDatabaseUrl } from './test-db.js';

/**
 * Gives a test file one database connection, and wraps EVERY test in a
 * transaction that is rolled back afterwards. Nothing a test writes is kept,
 * so each test starts from the same empty tables.
 *
 * Usage:  const ctx = useTestDb();   then inside tests:  ctx.db.query(...)
 */
export function useTestDb(): { db: pg.Client } {
  const ctx = {} as { db: pg.Client };

  beforeAll(async () => {
    ctx.db = new pg.Client({ connectionString: getTestDatabaseUrl() });
    await ctx.db.connect();
  });

  beforeEach(async () => {
    await ctx.db.query('BEGIN');
  });

  afterEach(async () => {
    await ctx.db.query('ROLLBACK');
  });

  afterAll(async () => {
    await ctx.db.end();
  });

  return ctx;
}

interface BranchInput {
  code?: string;
  name?: string;
  timezone?: string;
  address?: string;
  phone?: string | null;
  isActive?: boolean;
}

/** Inserts a branch with sensible defaults; pass only what the test cares about. */
export async function insertBranch(db: pg.Client, input: BranchInput = {}): Promise<string> {
  const { rows } = await db.query<{ branch_id: string }>(
    `INSERT INTO app.branch (code, name, timezone, address, phone, is_active)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING branch_id`,
    [
      input.code ?? 'ADD01',
      input.name ?? 'Test Branch',
      input.timezone ?? 'UTC',
      input.address ?? '1 Test Street',
      input.phone ?? null,
      input.isActive ?? true,
    ],
  );
  return rows[0]!.branch_id;
}

interface StaffInput {
  branchId: string;
  email?: string;
  fullName?: string;
  role?: string;
}

/** Inserts a staff member with sensible defaults. */
export async function insertStaff(db: pg.Client, input: StaffInput): Promise<string> {
  const { rows } = await db.query<{ staff_id: string }>(
    `INSERT INTO app.staff (branch_id, email, full_name, role)
     VALUES ($1, $2, $3, $4)
     RETURNING staff_id`,
    [
      input.branchId,
      input.email ?? 'staff@dinedesk.test',
      input.fullName ?? 'Test Staff',
      input.role ?? 'waiter',
    ],
  );
  return rows[0]!.staff_id;
}
