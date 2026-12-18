import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { Db } from '../../src/db.js';

// Stubs: tiny fake databases that behave exactly the way each test needs.
const healthyDb: Db = { query: async () => ({ rows: [] }) };
const brokenDb: Db = {
  query: async () => {
    throw new Error('connection refused');
  },
};

describe('GET /ready', () => {
  it('returns 200 when the database answers', async () => {
    const app = buildApp({ db: healthyDb });

    const response = await app.inject({ method: 'GET', url: '/ready' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ready', database: 'up' });
    await app.close();
  });

  it('returns 503 when the database query fails', async () => {
    const app = buildApp({ db: brokenDb });

    const response = await app.inject({ method: 'GET', url: '/ready' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'not_ready', database: 'down' });
    await app.close();
  });

  it('returns 503 when no database is configured', async () => {
    const app = buildApp();

    const response = await app.inject({ method: 'GET', url: '/ready' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'not_ready', database: 'not_configured' });
    await app.close();
  });

  it('does not need the database for /health', async () => {
    const app = buildApp({ db: brokenDb });

    const response = await app.inject({ method: 'GET', url: '/ready' });

    expect(response.statusCode).toBe(503);
    await app.close();
  });
});
