# Database

PostgreSQL. All application tables live in schema `app`.
Migration history lives in `public.schema_migrations`.

## Entity relationship diagram

```mermaid
erDiagram
  BRANCH ||--o{ STAFF : employs
  BRANCH {
    bigint branch_id PK
    text code UK "3 letters + 2 digits, e.g. ADD01"
    text name
    text timezone "IANA name, e.g. Africa/Addis_Ababa"
    text address
    text phone "optional"
    boolean is_active
    timestamptz created_at
    timestamptz updated_at "set by trigger"
  }
  STAFF {
    bigint staff_id PK
    bigint branch_id FK
    text email UK "unique, case-insensitive"
    text full_name
    text role "owner, manager, waiter, kitchen, cashier"
    date hired_on
    boolean is_active
    timestamptz created_at
    timestamptz updated_at "set by trigger"
  }
```

## Commands

| Command              | What it does                                               |
| -------------------- | ---------------------------------------------------------- |
| `npm run db:status`  | List migrations: applied, pending, or changed              |
| `npm run db:migrate` | Apply pending migrations (safe to run any number of times) |
| `npm run db:seed`    | Reset dev data (refuses in production)                     |

## Rules

- Never edit an applied migration. Add a new numbered file instead.
- Every foreign key gets an index.
- Name constraints: `<table>_<column>_ck|uq|idx`.
- Use `timestamptz` for moments, `date` for calendar days.
