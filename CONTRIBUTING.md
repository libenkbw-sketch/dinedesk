# Contributing

## Workflow

1. Branch from `main`: `git switch -c <type>/<short-name>` (e.g. `feat/menu-api`).
2. Commit with Conventional Commits: `type(scope): description`.
3. Run `npm run check` before pushing.
4. Open a pull request; merge only when checks pass.

## Commit types

feat, fix, docs, chore, refactor, test, ci, perf

## Automatic checks

- On commit: lint-staged runs ESLint + Prettier on staged files; commitlint checks the message.
- In CI (from Phase 2): typecheck, lint, format check, tests.
