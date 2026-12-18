-- One line of an order: "2 x Doro Wat".
CREATE TABLE app.order_item (
  order_item_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id      bigint NOT NULL REFERENCES app.customer_order (order_id) ON DELETE CASCADE,
  item_id       bigint NOT NULL REFERENCES app.menu_item (item_id) ON DELETE RESTRICT,
  -- SNAPSHOT: the name and price are COPIED from the menu when the line is added.
  -- Changing the menu tomorrow must not change what was sold today.
  item_name     text NOT NULL,
  unit_price    numeric(10,2) NOT NULL,
  quantity      integer NOT NULL,
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_item_unit_price_ck CHECK (unit_price >= 0),
  CONSTRAINT order_item_quantity_ck CHECK (quantity BETWEEN 1 AND 99)
);

CREATE INDEX order_item_order_id_idx ON app.order_item (order_id);
CREATE INDEX order_item_item_id_idx ON app.order_item (item_id);

CREATE TRIGGER order_item_set_updated_at
  BEFORE UPDATE ON app.order_item
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();