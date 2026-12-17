# ADR 0006: Database integration testing

- Status: Accepted
- Date: 2026-12-16

## Context

Stub databases cannot prove that SQL, constraints and triggers work.

## Decision

- A separate database `dinedesk_test`; a guard refuses any database not ending in `_test`.
- Vitest projects: `unit` (no database) and `integration` (real PostgreSQL).
- Global setup wipes the test database and applies all migrations with the real runner.
- Each test runs in a transaction that is rolled back (isolation without cleanup code).
- Test data builders (`insertBranch`, `insertStaff`) with defaults.
- Constraint tests assert on SQLSTATE code and constraint name, not message text.
- Repository pattern: SQL for a table lives in one `*-repository.ts` file taking a `Db`.
- Coverage is measured over unit and integration tests together; CI gives the test job a PostgreSQL service.

## Alternatives considered

- Testcontainers: most realistic, but needs Docker on every developer machine.
- pgTAP: tests written in SQL; needs an extension installed on the server.
- Truncating tables between tests: simpler but slower.

## Consequences

- Unit tests stay instant and need no database; the pre-commit hook runs only those.
- Rollback isolation cannot test code that commits its own transactions (revisit in the transactions phase).
- Integration test files run one at a time because they share one database.
