import type { Db } from './db.js';

/** A branch as the application sees it (camelCase). */
export interface Branch {
  id: string;
  code: string;
  name: string;
  timezone: string;
  address: string;
  phone: string | null;
  isActive: boolean;
}

/** A branch exactly as PostgreSQL returns it (snake_case). bigint arrives as a string. */
interface BranchRow extends Record<string, unknown> {
  branch_id: string;
  code: string;
  name: string;
  timezone: string;
  address: string;
  phone: string | null;
  is_active: boolean;
}

const BRANCH_COLUMNS = 'branch_id, code, name, timezone, address, phone, is_active';

function toBranch(row: BranchRow): Branch {
  return {
    id: row.branch_id,
    code: row.code,
    name: row.name,
    timezone: row.timezone,
    address: row.address,
    phone: row.phone,
    isActive: row.is_active,
  };
}

/** Lists branches ordered by code. By default only active ones. */
export async function listBranches(
  db: Db,
  { includeInactive = false }: { includeInactive?: boolean } = {},
): Promise<Branch[]> {
  const { rows } = await db.query<BranchRow>(
    `SELECT ${BRANCH_COLUMNS}
       FROM app.branch
      WHERE is_active OR $1
      ORDER BY code`,
    [includeInactive],
  );
  return rows.map(toBranch);
}

/** Finds one branch by its code (case-insensitive). Returns undefined when there is none. */
export async function findBranchByCode(db: Db, code: string): Promise<Branch | undefined> {
  const { rows } = await db.query<BranchRow>(
    `SELECT ${BRANCH_COLUMNS}
       FROM app.branch
      WHERE code = upper($1)`,
    [code],
  );
  const row = rows[0];
  return row ? toBranch(row) : undefined;
}
