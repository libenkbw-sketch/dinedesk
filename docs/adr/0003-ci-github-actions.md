# ADR 0003: Continuous integration with GitHub Actions

- Status: Accepted
- Date: 2026-12-03

## Context

Local hooks can be skipped (--no-verify) or missing. We need checks that always run
and can block a merge.

## Decision

GitHub Actions workflow `ci.yml`, triggered on pull requests and pushes to main:

- `quality` job: npm ci, typecheck, lint, format check.
- `build` job (needs quality): matrix on Node 22 and 24, build, smoke test /health.
  Node version pinned in `.nvmrc`. `main` protected by a ruleset requiring a PR and
  all three status checks.

## Consequences

- Nothing reaches main without passing checks; direct pushes are blocked.
- Free for public repositories.
- Every new required check must be added to the ruleset.
