# ADR 0002: Code quality tooling

- Status: Accepted
- Date: 2026-12-02

## Context

Code style and simple bugs should be caught automatically, not in code review.

## Decision

Prettier for formatting, ESLint (with typescript-eslint) for bug patterns,
eslint-config-prettier so they don't conflict, Husky + lint-staged for pre-commit checks,
commitlint with Conventional Commits for messages.

## Consequences

- Every commit is formatted and linted; style never comes up in review.
- Commit history can be turned into changelogs and version numbers automatically.
- Hooks can be skipped with `--no-verify`, so CI must repeat the same checks (Phase 2).
