import { describe, expect, it } from 'vitest';
import { getDatabaseUrl, getPort } from '../../src/config.js';

describe('getPort', () => {
  it('defaults to 3000 when PORT is not set', () => {
    expect(getPort({})).toBe(3000);
  });

  it('defaults to 3000 when PORT is an empty string', () => {
    expect(getPort({ PORT: '' })).toBe(3000);
  });

  it('returns PORT as a number when it is valid', () => {
    expect(getPort({ PORT: '8080' })).toBe(8080);
  });

  it.each(['abc', '0', '70000', '30.5', '-1'])('throws for invalid PORT "%s"', (value) => {
    expect(() => getPort({ PORT: value })).toThrow(/Invalid PORT/);
  });
});
describe('getDatabaseUrl', () => {
  it('returns the URL when it is a postgres URL', () => {
    const url = 'postgres://dinedesk:secret@localhost:5432/dinedesk';
    expect(getDatabaseUrl({ DATABASE_URL: url })).toBe(url);
  });

  it('accepts the postgresql:// prefix too', () => {
    const url = 'postgresql://u:p@db.example.com/dinedesk';
    expect(getDatabaseUrl({ DATABASE_URL: url })).toBe(url);
  });

  it.each([undefined, ''])('throws a helpful error when DATABASE_URL is %s', (value) => {
    expect(() => getDatabaseUrl({ DATABASE_URL: value })).toThrow(/DATABASE_URL is not set/);
  });

  it('throws when DATABASE_URL is not a postgres URL', () => {
    expect(() => getDatabaseUrl({ DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /must start with postgres/,
    );
  });
});
