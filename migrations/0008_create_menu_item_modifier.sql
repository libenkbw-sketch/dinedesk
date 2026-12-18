-- A modifier is an optional extra on one item: "Extra cheese +1.50", "No onions +0.00".
CREATE TABLE app.menu_item_modifier (
  modifier_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- CASCADE: a modifier has no meaning without its item, so it is deleted with it.
  item_id     bigint NOT NULL REFERENCES app.menu_item (item_id) ON DELETE CASCADE,
  name        text NOT NULL,
  price_delta numeric(10,2) NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_item_modifier_name_not_blank_ck CHECK (btrim(name) <> ''),
  CONSTRAINT menu_item_modifier_price_delta_ck CHECK (price_delta >= 0)
);

CREATE UNIQUE INDEX menu_item_modifier_item_name_uq
  ON app.menu_item_modifier (item_id, lower(name));

CREATE TRIGGER menu_item_modifier_set_updated_at
  BEFORE UPDATE ON app.menu_item_modifier
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();