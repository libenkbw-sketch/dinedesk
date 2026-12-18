-- A physical table in a branch's dining room. ("table" alone is a reserved SQL word.)
CREATE TABLE app.dining_table (
  table_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id  bigint NOT NULL REFERENCES app.branch (branch_id) ON DELETE RESTRICT,
  label      text NOT NULL,
  seats      integer NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dining_table_label_not_blank_ck CHECK (btrim(label) <> ''),
  CONSTRAINT dining_table_seats_ck CHECK (seats BETWEEN 1 AND 20)
);

-- One "T1" per branch. Also serves lookups by branch_id (leftmost column).
CREATE UNIQUE INDEX dining_table_branch_label_uq ON app.dining_table (branch_id, lower(label));

CREATE TRIGGER dining_table_set_updated_at
  BEFORE UPDATE ON app.dining_table
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();