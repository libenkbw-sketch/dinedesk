-- An extra chosen for one order line: "Extra injera" on that Doro Wat.
CREATE TABLE app.order_item_modifier (
  order_item_id bigint NOT NULL REFERENCES app.order_item (order_item_id) ON DELETE CASCADE,
  modifier_id   bigint NOT NULL REFERENCES app.menu_item_modifier (modifier_id) ON DELETE RESTRICT,
  -- SNAPSHOT, like order_item: copied from the menu at the time of sale.
  modifier_name text NOT NULL,
  price_delta   numeric(10,2) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_item_modifier_price_delta_ck CHECK (price_delta >= 0),
  -- Composite primary key: the same extra cannot be added twice to one line.
  PRIMARY KEY (order_item_id, modifier_id)
);

CREATE INDEX order_item_modifier_modifier_id_idx ON app.order_item_modifier (modifier_id);