-- A branch is one physical restaurant location.
CREATE TABLE app.branch (
    branch_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       text NOT NULL UNIQUE,
    name       text NOT NULL,
    timezone   text NOT NULL DEFAULT 'UTC',
    address    text NOT NULL,
    phone      text,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT branch_code_format_ck CHECK (code ~ '^[A-Z]{3}[0-9]{2}$'),
    CONSTRAINT branch_name_not_blank_ck CHECK (btrim(name) <> '')
);

COMMENT ON TABLE app.branch IS 'One physical restaurant location.';
COMMENT ON COLUMN app.branch.code IS 'Short human code, e.g. ADD01: 3 letters + 2 digits.';