import { describe, expect, it } from 'vitest';
import { insertBranch, insertStaff, useTestDb } from './helpers.js';

// PostgreSQL error codes (SQLSTATE). The pg driver puts them on error.code.
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
// ON DELETE RESTRICT: PostgreSQL 18 and later report 23001; older versions report 23503.
const RESTRICT_VIOLATION = /^(23001|23503)$/;
const NOT_NULL_VIOLATION = '23502';

describe('app.branch constraints', () => {
  const ctx = useTestDb();

  it('accepts a valid branch and fills in the defaults', async () => {
    await insertBranch(ctx.db, { code: 'NYC01' });

    const { rows } = await ctx.db.query(
      `SELECT timezone, is_active, created_at = updated_at AS same_time
         FROM app.branch WHERE code = 'NYC01'`,
    );

    expect(rows[0]).toEqual({ timezone: 'UTC', is_active: true, same_time: true });
  });

  it.each(['add01', 'AD01', 'ADD1', 'ADD001', 'ADD-1'])(
    'rejects the badly formatted code "%s"',
    async (code) => {
      await expect(insertBranch(ctx.db, { code })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'branch_code_format_ck',
      });
    },
  );

  it('rejects a name made only of spaces', async () => {
    await expect(insertBranch(ctx.db, { name: '   ' })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'branch_name_not_blank_ck',
    });
  });

  it('rejects two branches with the same code', async () => {
    await insertBranch(ctx.db, { code: 'MEL01' });

    await expect(insertBranch(ctx.db, { code: 'MEL01' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('rejects a branch without an address', async () => {
    const insert = ctx.db.query(
      `INSERT INTO app.branch (code, name) VALUES ('ADD01', 'No address')`,
    );

    await expect(insert).rejects.toMatchObject({ code: NOT_NULL_VIOLATION, column: 'address' });
  });
});

describe('app.staff constraints', () => {
  const ctx = useTestDb();

  it('rejects a role that is not in the list', async () => {
    const branchId = await insertBranch(ctx.db);

    await expect(insertStaff(ctx.db, { branchId, role: 'chef' })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'staff_role_ck',
    });
  });

  it('treats emails as the same regardless of upper and lower case', async () => {
    const branchId = await insertBranch(ctx.db);
    await insertStaff(ctx.db, { branchId, email: 'hana@dinedesk.test' });

    await expect(
      insertStaff(ctx.db, { branchId, email: 'HANA@DineDesk.test' }),
    ).rejects.toMatchObject({ code: UNIQUE_VIOLATION, constraint: 'staff_email_lower_uq' });
  });

  it('rejects an email with no @', async () => {
    const branchId = await insertBranch(ctx.db);

    await expect(insertStaff(ctx.db, { branchId, email: 'not-an-email' })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'staff_email_format_ck',
    });
  });

  it('rejects staff for a branch that does not exist', async () => {
    await expect(insertStaff(ctx.db, { branchId: '999999' })).rejects.toMatchObject({
      code: FOREIGN_KEY_VIOLATION,
      constraint: 'staff_branch_id_fkey',
    });
  });

  it('refuses to delete a branch that still has staff', async () => {
    const branchId = await insertBranch(ctx.db);
    await insertStaff(ctx.db, { branchId });

    const del = ctx.db.query('DELETE FROM app.branch WHERE branch_id = $1', [branchId]);

    await expect(del).rejects.toMatchObject({
      code: expect.stringMatching(RESTRICT_VIOLATION),
      constraint: 'staff_branch_id_fkey',
    });
  });

  it('allows deleting a branch with no staff', async () => {
    const branchId = await insertBranch(ctx.db);

    const result = await ctx.db.query('DELETE FROM app.branch WHERE branch_id = $1', [branchId]);

    expect(result.rowCount).toBe(1);
  });
});

describe('updated_at trigger', () => {
  const ctx = useTestDb();

  it('moves updated_at forward on update and leaves created_at alone', async () => {
    const branchId = await insertBranch(ctx.db);
    // Pretend the row is old. now() does not change inside one transaction,
    // so without this the "before" and "after" times would be identical.
    await ctx.db.query(
      `UPDATE app.branch SET created_at = '2020-01-01', updated_at = '2020-01-01'
        WHERE branch_id = $1`,
      [branchId],
    );

    await ctx.db.query(`UPDATE app.branch SET name = 'Renamed' WHERE branch_id = $1`, [branchId]);

    const { rows } = await ctx.db.query<{ created_year: number; updated_recently: boolean }>(
      `SELECT extract(year FROM created_at)::int AS created_year,
              updated_at > now() - interval '1 hour' AS updated_recently
         FROM app.branch WHERE branch_id = $1`,
      [branchId],
    );
    expect(rows[0]).toEqual({ created_year: 2020, updated_recently: true });
  });
});

describe('test isolation', () => {
  const ctx = useTestDb();

  it('starts every test with empty tables (first)', async () => {
    await insertBranch(ctx.db, { code: 'ADD01' });
    const { rows } = await ctx.db.query('SELECT count(*)::int AS n FROM app.branch');
    expect(rows[0]).toEqual({ n: 1 });
  });

  it('starts every test with empty tables (second)', async () => {
    // The branch from the previous test was rolled back, so the same code is free again.
    await insertBranch(ctx.db, { code: 'ADD01' });
    const { rows } = await ctx.db.query('SELECT count(*)::int AS n FROM app.branch');
    expect(rows[0]).toEqual({ n: 1 });
  });
});
