import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { findBranchByCode, listBranches } from '../branch-repository.js';
import type { Db } from '../db.js';
import { NotFoundError } from '../errors.js';
import { getMenu } from '../menu-repository.js';
import { parse } from '../validation.js';

// What a valid branch code in the URL looks like. Lower case is accepted and
// turned into upper case, so /branches/add01 works.
const branchParams = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}[0-9]{2}$/, 'must be 3 letters followed by 2 digits, for example ADD01'),
});

// Query strings always arrive as text, so "true"/"false" are text here and
// become a real boolean after validation.
const listQuery = z.object({
  includeInactive: z
    .enum(['true', 'false'], { error: 'must be true or false' })
    .default('false')
    .transform((value) => value === 'true'),
});

/**
 * The branch endpoints. A Fastify "plugin": a function that adds routes to an app.
 * It receives the database from outside, so tests and scripts can pass their own.
 */
export function branchRoutes(db: Db): FastifyPluginAsync {
  return async (app) => {
    // GET /branches            -> active branches
    // GET /branches?includeInactive=true
    app.get('/branches', async (request) => {
      const { includeInactive } = parse(listQuery, request.query);
      const branches = await listBranches(db, { includeInactive });
      return { data: branches };
    });

    // GET /branches/ADD01
    app.get('/branches/:code', async (request) => {
      const { code } = parse(branchParams, request.params);
      const branch = await findBranchByCode(db, code);
      if (!branch) throw new NotFoundError(`Branch ${code}`);
      return { data: branch };
    });

    // GET /branches/ADD01/menu
    app.get('/branches/:code/menu', async (request) => {
      const { code } = parse(branchParams, request.params);
      const menu = await getMenu(db, code);
      if (!menu) throw new NotFoundError(`Branch ${code}`);
      return { data: menu };
    });
  };
}
