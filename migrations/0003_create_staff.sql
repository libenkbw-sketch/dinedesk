-- A staff member works at exactly one branch and has one role.
CREATE TABLE app.staff (
  staff_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id  bigint NOT NULL REFERENCES app.branch (branch_id) ON DELETE RESTRICT,
  email      text NOT NULL,
  full_name  text NOT NULL,
  role       text NOT NULL,
  hired_on   date NOT NULL DEFAULT current_date,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_role_ck CHECK (role IN ('owner', 'manager', 'waiter', 'kitchen', 'cashier')),
  CONSTRAINT staff_email_format_ck CHECK (email LIKE '_%@_%._%'),
  CONSTRAINT staff_full_name_not_blank_ck CHECK (btrim(full_name) <> '')
);

-- Emails are unique regardless of upper/lower case: Ana@x.com and ana@x.com are the same person.
CREATE UNIQUE INDEX staff_email_lower_uq ON app.staff (lower(email));

-- Postgres does NOT index foreign keys automatically. We look up staff by branch constantly.
CREATE INDEX staff_branch_id_idx ON app.staff (branch_id);