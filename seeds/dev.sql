-- Development seed data. Resets the tables, then inserts a small known data set.
TRUNCATE app.staff, app.branch RESTART IDENTITY CASCADE;

INSERT INTO app.branch (code, name, timezone, address, phone) VALUES
  ('ADD01', 'DineDesk Bole',          'Africa/Addis_Ababa',  'Bole Road, Addis Ababa',        '+251 11 000 0001'),
  ('MEL01', 'DineDesk Melbourne CBD', 'Australia/Melbourne', '100 Collins St, Melbourne VIC', '+61 3 0000 0001'),
  ('NYC01', 'DineDesk Midtown',       'America/New_York',    '500 5th Ave, New York, NY',     NULL);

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