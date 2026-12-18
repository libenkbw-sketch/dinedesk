-- A menu category groups items on one branch's menu: Starters, Mains, Drinks...
CREATE TABLE app.menu_category (
  category_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id   bigint NOT NULL REFERENCES app.branch (branch_id) ON DELETE RESTRICT,
  name        text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_category_name_not_blank_ck CHECK (btrim(name) <> ''),
  CONSTRAINT menu_category_sort_order_ck CHECK (sort_order >= 0)
);

-- One "Drinks" per branch, whatever the capitals. Because branch_id is the FIRST
-- column, this index also serves lookups by branch_id (no separate FK index needed).
CREATE UNIQUE INDEX menu_category_branch_name_uq ON app.menu_category (branch_id, lower(name));

CREATE TRIGGER menu_category_set_updated_at
  BEFORE UPDATE ON app.menu_category
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();