-- One order: everything a table (or a takeaway customer) asks for in one visit.
-- ("order" alone is a reserved SQL word.)
CREATE TABLE app.customer_order (
  order_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id          bigint NOT NULL REFERENCES app.branch (branch_id) ON DELETE RESTRICT,
  table_id           bigint REFERENCES app.dining_table (table_id) ON DELETE RESTRICT,
  opened_by_staff_id bigint NOT NULL REFERENCES app.staff (staff_id) ON DELETE RESTRICT,
  order_type         text NOT NULL,
  status             text NOT NULL DEFAULT 'open',
  notes              text,
  opened_at          timestamptz NOT NULL DEFAULT now(),
  closed_at          timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_order_type_ck CHECK (order_type IN ('dine_in', 'takeaway')),
  CONSTRAINT customer_order_status_ck
    CHECK (status IN ('open', 'sent_to_kitchen', 'served', 'paid', 'cancelled')),
  -- Dine-in orders have a table; takeaway orders do not. Both sides must agree.
  CONSTRAINT customer_order_table_matches_type_ck
    CHECK ((order_type = 'dine_in') = (table_id IS NOT NULL)),
  CONSTRAINT customer_order_closed_after_opened_ck
    CHECK (closed_at IS NULL OR closed_at >= opened_at)
);

-- "Show me this branch's open orders" is the most common question asked of this table.
CREATE INDEX customer_order_branch_status_idx ON app.customer_order (branch_id, status);
CREATE INDEX customer_order_table_id_idx ON app.customer_order (table_id);
CREATE INDEX customer_order_opened_by_staff_id_idx ON app.customer_order (opened_by_staff_id);

CREATE TRIGGER customer_order_set_updated_at
  BEFORE UPDATE ON app.customer_order
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();