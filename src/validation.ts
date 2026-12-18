import type { z } from 'zod';
import { ValidationError } from './errors.js';

/**
 * Checks unknown input against a Zod schema.
 * Returns the cleaned, typed value, or throws a ValidationError (HTTP 400)
 * listing every field that is wrong.
 */
export function parse<Schema extends z.ZodType>(schema: Schema, input: unknown): z.infer<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  throw new ValidationError(
    result.error.issues.map((issue) => ({
      field: issue.path.join('.') || '(request)',
      message: issue.message,
    })),
  );
}
