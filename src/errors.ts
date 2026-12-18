import type { FastifyInstance } from 'fastify';

/**
 * An error the API knows how to answer. Throw one of these anywhere in a route
 * and the error handler below turns it into the right HTTP response.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/** 404: the thing that was asked for does not exist. */
export class NotFoundError extends AppError {
  constructor(what: string) {
    super(404, 'not_found', `${what} not found`);
    this.name = 'NotFoundError';
  }
}

/** 400: the request itself is wrong (bad parameter, bad body). */
export class ValidationError extends AppError {
  constructor(details: { field: string; message: string }[]) {
    super(400, 'validation_failed', 'The request is not valid', details);
    this.name = 'ValidationError';
  }
}

/** 409: the request is valid, but it clashes with the current data. */
export class ConflictError extends AppError {
  constructor(code: string, message: string) {
    super(409, code, message);
    this.name = 'ConflictError';
  }
}

/** Every error response has this one shape. */
interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/**
 * Registers the two handlers that make every failure answer in the same shape:
 * one for unknown URLs, one for anything thrown while handling a request.
 */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    const body: ErrorBody = {
      error: { code: 'route_not_found', message: `No route for ${request.method} ${request.url}` },
    };
    return reply.code(404).send(body);
  });

  app.setErrorHandler((err: unknown, request, reply) => {
    // 1. Our own errors: we chose the status and the message, so they are safe to send.
    if (err instanceof AppError) {
      const body: ErrorBody = { error: { code: err.code, message: err.message } };
      if (err.details !== undefined) body.error.details = err.details;
      return reply.code(err.statusCode).send(body);
    }

    // 2. Errors raised by Fastify for a bad request (for example a body that is not valid JSON).
    if (
      typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      typeof err.statusCode === 'number' &&
      err.statusCode >= 400 &&
      err.statusCode < 500
    ) {
      const message = err instanceof Error ? err.message : 'Bad request';
      const body: ErrorBody = { error: { code: 'bad_request', message } };
      return reply.code(err.statusCode).send(body);
    }

    // 3. Everything else is a bug or an outage. Log the details for us;
    //    tell the caller nothing about our internals.
    request.log.error({ err }, 'unhandled error');
    const body: ErrorBody = {
      error: { code: 'internal_error', message: 'Something went wrong on our side' },
    };
    return reply.code(500).send(body);
  });
}
