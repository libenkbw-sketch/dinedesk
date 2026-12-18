import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { findBranchByCode } from '../branch-repository.js';
import type { Db } from '../db.js';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../errors.js';
import {
  createReservation,
  findAvailableTables,
  listReservations,
  type ReservationRefusal,
} from '../reservation-repository.js';
import { parse } from '../validation.js';
import { branchParams, idText, instant, partySize } from './schemas.js';

// ?partySize=2&startsAt=...&endsAt=...
const availabilityQuery = z
  .object({ partySize, startsAt: instant, endsAt: instant })
  .refine((query) => query.startsAt < query.endsAt, {
    path: ['endsAt'],
    message: 'must be after startsAt',
  });

// ?from=...&to=...
const listQuery = z
  .object({ from: instant, to: instant })
  .refine((query) => query.from < query.to, { path: ['to'], message: 'must be after from' });

// The JSON body of POST /reservations.
const newReservationBody = z
  .object({
    tableId: idText,
    customerName: z
      .string({ error: 'is required' })
      .trim()
      .min(1, 'is required')
      .max(100, 'must be at most 100 characters'),
    customerPhone: z
      .string({ error: 'is required' })
      .trim()
      .regex(/^\+?[0-9 ]{7,20}$/, 'must be a phone number, for example +251 91 000 0000'),
    partySize,
    startsAt: instant,
    endsAt: instant,
  })
  .refine((body) => body.startsAt < body.endsAt, {
    path: ['endsAt'],
    message: 'must be after startsAt',
  });

/**
 * Turns "the repository said no, and here is why" into the matching HTTP error.
 * Record<ReservationRefusal, ...> makes TypeScript complain if a reason is ever
 * added to the repository and forgotten here.
 */
const refusalErrors: Record<ReservationRefusal, () => AppError> = {
  table_not_found: () => new NotFoundError('Table'),
  table_taken: () =>
    new ConflictError('table_taken', 'That table is already booked for part of that time'),
  table_too_small: () =>
    new ConflictError('table_too_small', 'That table does not have enough seats for the party'),
  invalid_time: () =>
    new ValidationError([
      { field: 'endsAt', message: 'the booking must end after it starts and last at most 6 hours' },
    ]),
};

export function reservationRoutes(db: Db): FastifyPluginAsync {
  /** Stops with a 404 when the branch does not exist. */
  async function requireBranch(code: string): Promise<void> {
    const branch = await findBranchByCode(db, code);
    if (!branch) throw new NotFoundError(`Branch ${code}`);
  }

  return async (app) => {
    // GET /branches/ADD01/tables/available?partySize=2&startsAt=...&endsAt=...
    app.get('/branches/:code/tables/available', async (request) => {
      const { code } = parse(branchParams, request.params);
      const search = parse(availabilityQuery, request.query);
      await requireBranch(code);
      const tables = await findAvailableTables(db, { branchCode: code, ...search });
      return { data: tables };
    });

    // GET /branches/ADD01/reservations?from=...&to=...
    app.get('/branches/:code/reservations', async (request) => {
      const { code } = parse(branchParams, request.params);
      const span = parse(listQuery, request.query);
      await requireBranch(code);
      const reservations = await listReservations(db, { branchCode: code, ...span });
      return { data: reservations };
    });

    // POST /reservations   with a JSON body
    app.post('/reservations', async (request, reply) => {
      const input = parse(newReservationBody, request.body);
      const result = await createReservation(db, input);
      if (!result.ok) throw refusalErrors[result.reason]();
      // 201 Created: something new now exists because of this request.
      return reply.code(201).send({ data: result.reservation });
    });
  };
}
