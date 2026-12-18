-- btree_gist ships with PostgreSQL. It lets a GiST index compare ordinary values
-- (like a table id) with "=", which the no-double-booking rule in the next
-- migration needs. It is a "trusted" extension: the database owner may install it.
CREATE EXTENSION IF NOT EXISTS btree_gist;