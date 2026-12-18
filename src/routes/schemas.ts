import { z } from 'zod';

/**
 * Small validation pieces that more than one route file needs.
 * Each one is written once here so every endpoint applies the same rule.
 */

/** The :code part of /branches/:code. Lower case is accepted and made upper case. */
export const branchParams = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}[0-9]{2}$/, 'must be 3 letters followed by 2 digits, for example ADD01'),
});

/**
 * A database id. Ids are bigint in PostgreSQL and travel as text in JSON,
 * because JavaScript numbers cannot hold every bigint exactly.
 */
export const idText = z
  .string({ error: 'must be an id written as text, for example "3"' })
  .regex(/^[1-9][0-9]{0,17}$/, 'must be an id written as text, for example "3"');

/**
 * A moment in time, written the ISO 8601 way with a time zone:
 * 2026-12-19T19:00:00Z or 2026-12-19T22:00:00+03:00. Becomes a Date.
 */
export const instant = z.iso
  .datetime({
    offset: true,
    error: 'must be a date and time with a zone, for example 2026-12-19T19:00:00Z',
  })
  .transform((text) => new Date(text));

/** Number of guests. Arrives as text in a query string, so it is converted first. */
export const partySize = z.coerce
  .number({ error: 'must be a whole number from 1 to 20' })
  .int('must be a whole number from 1 to 20')
  .min(1, 'must be a whole number from 1 to 20')
  .max(20, 'must be a whole number from 1 to 20');
