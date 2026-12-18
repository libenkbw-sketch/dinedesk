-- Money received for an order (or given back). An order may have several:
-- a split bill, part cash and part card, or a later refund.
CREATE TABLE app.payment (
  payment_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id             bigint NOT NULL REFERENCES app.customer_order (order_id) ON DELETE RESTRICT,
  recorded_by_staff_id bigint NOT NULL REFERENCES app.staff (staff_id) ON DELETE RESTRICT,
  kind                 text NOT NULL DEFAULT 'payment',
  method               text NOT NULL,
  -- Always positive; "kind" says whether it came in or went back out.
  amount               numeric(10,2) NOT NULL,
  paid_at              timestamptz NOT NULL DEFAULT now(),
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_kind_ck CHECK (kind IN ('payment', 'refund')),
  CONSTRAINT payment_method_ck CHECK (method IN ('cash', 'card', 'mobile')),
  CONSTRAINT payment_amount_ck CHECK (amount > 0)
);

CREATE INDEX payment_order_id_idx ON app.payment (order_id);
CREATE INDEX payment_recorded_by_staff_id_idx ON app.payment (recorded_by_staff_id);