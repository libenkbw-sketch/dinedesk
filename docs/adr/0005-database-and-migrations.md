# ADR 0005: PostgreSQL access and migrations

- Status: Accepted
- Date: 2026-12-10

## Context

The schema must be identical on every laptop, in CI and in production, and change safely over time.

## Decision

- `pg` driver with a connection pool (max 10) in the server; a single client in scripts.
- App connects as its own role `dinedesk`, which owns only the `dinedesk` database.
- Configuration from environment variables; `.env` locally (git-ignored), `.env.example` committed.
- Own forward-only migration runner: numbered SQL files, one transaction per migration,
  SHA-256 checksums to forbid editing applied migrations, advisory lock against concurrent runs.
- `/health` (liveness, no database) and `/ready` (readiness, runs `SELECT 1`).
- CI runs migrations twice on an empty PostgreSQL service container and smoke-tests `/ready`.

## Alternatives considered

- Migration libraries (node-pg-migrate, dbmate, Flyway): mature, but hide how migrations work.
- ORM-generated migrations (Prisma, TypeORM): less control over SQL; learning SQL is a goal.

## Consequences

- Every schema change is reviewed in a pull request as plain SQL.
- No down migrations: reversing a change means writing a new migration.
