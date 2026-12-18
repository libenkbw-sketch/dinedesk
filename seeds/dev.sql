-- Development seed data. Resets the tables, then inserts a small known data set.
-- CASCADE also empties every table that references these (menu tables, staff).
TRUNCATE app.branch RESTART IDENTITY CASCADE;

INSERT INTO app.branch (code, name, timezone, address, phone, currency) VALUES
  ('ADD01', 'DineDesk Bole',          'Africa/Addis_Ababa',  'Bole Road, Addis Ababa',        '+251 11 000 0001', 'ETB'),
  ('MEL01', 'DineDesk Melbourne CBD', 'Australia/Melbourne', '100 Collins St, Melbourne VIC', '+61 3 0000 0001',  'AUD'),
  ('NYC01', 'DineDesk Midtown',       'America/New_York',    '500 5th Ave, New York, NY',     NULL,               'USD');

-- INSERT ... SELECT: look up each branch_id from its code instead of hard-coding ids.
INSERT INTO app.staff (branch_id, email, full_name, role)
SELECT b.branch_id, s.email, s.full_name, s.role
FROM (VALUES
  ('ADD01', 'abebe@dinedesk.test',  'Abebe Kebede',  'owner'),
  ('ADD01', 'hana@dinedesk.test',   'Hana Tesfaye',  'manager'),
  ('ADD01', 'dawit@dinedesk.test',  'Dawit Alemu',   'waiter'),
  ('ADD01', 'meron@dinedesk.test',  'Meron Girma',   'kitchen'),
  ('MEL01', 'olivia@dinedesk.test', 'Olivia Smith',  'manager'),
  ('MEL01', 'jack@dinedesk.test',   'Jack Nguyen',   'waiter'),
  ('MEL01', 'priya@dinedesk.test',  'Priya Sharma',  'cashier'),
  ('NYC01', 'maria@dinedesk.test',  'Maria Lopez',   'manager'),
  ('NYC01', 'james@dinedesk.test',  'James Carter',  'kitchen')
) AS s (branch_code, email, full_name, role)
JOIN app.branch AS b ON b.code = s.branch_code;

-- Menu categories.
INSERT INTO app.menu_category (branch_id, name, sort_order)
SELECT b.branch_id, c.name, c.sort_order
FROM (VALUES
  ('ADD01', 'Starters', 1),
  ('ADD01', 'Mains',    2),
  ('ADD01', 'Drinks',   3),
  ('MEL01', 'Mains',    1),
  ('MEL01', 'Drinks',   2),
  ('NYC01', 'Mains',    1)
) AS c (branch_code, name, sort_order)
JOIN app.branch AS b ON b.code = c.branch_code;

-- Menu items. Categories are found by branch code + category name.
INSERT INTO app.menu_item (category_id, name, description, price, tags, sort_order)
SELECT c.category_id, i.name, i.description, i.price, i.tags, i.sort_order
FROM (VALUES
  ('ADD01', 'Starters', 'Sambusa',       'Crisp pastry filled with spiced lentils', 120.00, ARRAY['vegan'],             1),
  ('ADD01', 'Mains',    'Doro Wat',      'Spicy chicken stew with egg and injera',  450.00, ARRAY['spicy', 'halal'],    1),
  ('ADD01', 'Mains',    'Shiro',         'Chickpea stew with injera',               280.00, ARRAY['vegan'],             2),
  ('ADD01', 'Mains',    'Tibs',          'Sauteed beef with rosemary',              520.00, ARRAY['halal'],             3),
  ('ADD01', 'Drinks',   'Buna',          'Traditional Ethiopian coffee',             60.00, ARRAY['vegan'],             1),
  ('MEL01', 'Mains',    'Chicken Parma', 'Crumbed chicken, napoli, cheese, chips',   28.50, ARRAY[]::text[],            1),
  ('MEL01', 'Mains',    'Pumpkin Risotto', 'Roast pumpkin, sage, parmesan',          24.00, ARRAY['vegetarian', 'gluten_free'], 2),
  ('MEL01', 'Drinks',   'Flat White',    NULL,                                        5.50, ARRAY['vegetarian'],        1),
  ('NYC01', 'Mains',    'Cheeseburger',  'Beef patty, cheddar, pickles, fries',      18.00, ARRAY[]::text[],            1)
) AS i (branch_code, category_name, name, description, price, tags, sort_order)
JOIN app.branch AS b ON b.code = i.branch_code
JOIN app.menu_category AS c ON c.branch_id = b.branch_id AND c.name = i.category_name;

-- Modifiers (optional extras).
INSERT INTO app.menu_item_modifier (item_id, name, price_delta)
SELECT i.item_id, m.name, m.price_delta
FROM (VALUES
  ('Doro Wat',      'Extra injera',  30.00),
  ('Doro Wat',      'Extra egg',     40.00),
  ('Chicken Parma', 'Swap chips for salad', 0.00),
  ('Flat White',    'Oat milk',       0.80),
  ('Cheeseburger',  'Extra patty',    6.00),
  ('Cheeseburger',  'Bacon',          3.00)
) AS m (item_name, name, price_delta)
JOIN app.menu_item AS i ON i.name = m.item_name;