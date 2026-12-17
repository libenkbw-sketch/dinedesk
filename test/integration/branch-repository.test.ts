import { describe, expect, it } from 'vitest';
import { findBranchByCode, listBranches } from '../../src/branch-repository.js';
import { insertBranch, useTestDb } from './helpers.js';

describe('listBranches', () => {
  const ctx = useTestDb();

  it('returns an empty list when there are no branches', async () => {
    expect(await listBranches(ctx.db)).toEqual([]);
  });

  it('returns branches ordered by code, in camelCase', async () => {
    await insertBranch(ctx.db, { code: 'NYC01', name: 'Midtown' });
    const addId = await insertBranch(ctx.db, {
      code: 'ADD01',
      name: 'Bole',
      timezone: 'Africa/Addis_Ababa',
      address: 'Bole Road',
      phone: '+251 11 000 0001',
    });

    const branches = await listBranches(ctx.db);

    expect(branches.map((b) => b.code)).toEqual(['ADD01', 'NYC01']);
    expect(branches[0]).toEqual({
      id: addId,
      code: 'ADD01',
      name: 'Bole',
      timezone: 'Africa/Addis_Ababa',
      address: 'Bole Road',
      phone: '+251 11 000 0001',
      isActive: true,
    });
  });

  it('hides inactive branches by default', async () => {
    await insertBranch(ctx.db, { code: 'ADD01' });
    await insertBranch(ctx.db, { code: 'MEL01', isActive: false });

    const branches = await listBranches(ctx.db);

    expect(branches.map((b) => b.code)).toEqual(['ADD01']);
  });

  it('includes inactive branches when asked', async () => {
    await insertBranch(ctx.db, { code: 'ADD01' });
    await insertBranch(ctx.db, { code: 'MEL01', isActive: false });

    const branches = await listBranches(ctx.db, { includeInactive: true });

    expect(branches.map((b) => b.code)).toEqual(['ADD01', 'MEL01']);
  });

  it('returns null, not undefined, for a missing phone', async () => {
    await insertBranch(ctx.db, { phone: null });

    const [branch] = await listBranches(ctx.db);

    expect(branch?.phone).toBeNull();
  });
});

describe('findBranchByCode', () => {
  const ctx = useTestDb();

  it('finds a branch by its code', async () => {
    const id = await insertBranch(ctx.db, { code: 'MEL01', name: 'Melbourne CBD' });

    const branch = await findBranchByCode(ctx.db, 'MEL01');

    expect(branch).toMatchObject({ id, code: 'MEL01', name: 'Melbourne CBD' });
  });

  it('ignores upper and lower case', async () => {
    await insertBranch(ctx.db, { code: 'MEL01' });

    expect(await findBranchByCode(ctx.db, 'mel01')).toMatchObject({ code: 'MEL01' });
  });

  it('returns undefined when the branch does not exist', async () => {
    expect(await findBranchByCode(ctx.db, 'XXX99')).toBeUndefined();
  });

  it('treats the code as data, never as SQL', async () => {
    await insertBranch(ctx.db, { code: 'ADD01' });

    const branch = await findBranchByCode(ctx.db, "ADD01' OR '1'='1");

    expect(branch).toBeUndefined();
  });
});
