-- A booking of one table for a span of time.
CREATE TABLE app.reservation (
  reservation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_id       bigint NOT NULL REFERENCES app.dining_table (table_id) ON DELETE RESTRICT,
  customer_name  text NOT NULL,
  customer_phone text NOT NULL,
  party_size     integer NOT NULL,
  -- One column holding start AND end. '[)' = start included, end excluded.
  during         tstzrange NOT NULL,
  status         text NOT NULL DEFAULT 'booked',
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reservation_customer_name_not_blank_ck CHECK (btrim(customer_name) <> ''),
  CONSTRAINT reservation_customer_phone_not_blank_ck CHECK (btrim(customer_phone) <> ''),
  CONSTRAINT reservation_party_size_ck CHECK (party_size BETWEEN 1 AND 20),
  CONSTRAINT reservation_status_ck
    CHECK (status IN ('booked', 'seated', 'completed', 'cancelled', 'no_show')),
  -- A real span of time: not empty, not open-ended.
  CONSTRAINT reservation_during_bounded_ck
    CHECK (NOT isempty(during) AND NOT lower_inf(during) AND NOT upper_inf(during)),
  CONSTRAINT reservation_duration_ck
    CHECK (upper(during) - lower(during) BETWEEN interval '15 minutes' AND interval '6 hours'),

  -- THE RULE: no two live reservations for the same table may overlap in time.
  --   table_id WITH =   "same table"
  --   during   WITH &&  "time spans overlap"
  -- Cancelled, completed and no-show reservations do not block the table.
  CONSTRAINT reservation_no_overlap_ex
    EXCLUDE USING gist (table_id WITH =, during WITH &&)
    WHERE (status IN ('booked', 'seated'))
);

CREATE TRIGGER reservation_set_updated_at
  BEFORE UPDATE ON app.reservation
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();