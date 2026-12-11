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

## Database

1. Copy `.env.example` to `.env` and set your local password.
2. `npm run db:migrate`, then `npm run db:seed`.
3. Schema changes: add `migrations/NNNN_description.sql` (next number). Never edit an applied file.
   See [docs/database.md](docs/database.md).
