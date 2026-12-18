-- A menu item is one thing a customer can order.
CREATE TABLE app.menu_item (
  item_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id  bigint NOT NULL REFERENCES app.menu_category (category_id) ON DELETE RESTRICT,
  name         text NOT NULL,
  description  text,
  price        numeric(10,2) NOT NULL,
  tags         text[] NOT NULL DEFAULT '{}',
  is_available boolean NOT NULL DEFAULT true,
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_item_name_not_blank_ck CHECK (btrim(name) <> ''),
  CONSTRAINT menu_item_price_ck CHECK (price >= 0),
  CONSTRAINT menu_item_sort_order_ck CHECK (sort_order >= 0),
  -- Every tag must come from this list ("<@" means "is contained in").
  CONSTRAINT menu_item_tags_ck
    CHECK (tags <@ ARRAY['vegetarian', 'vegan', 'gluten_free', 'spicy', 'halal']::text[])
);

CREATE UNIQUE INDEX menu_item_category_name_uq ON app.menu_item (category_id, lower(name));

CREATE TRIGGER menu_item_set_updated_at
  BEFORE UPDATE ON app.menu_item
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();