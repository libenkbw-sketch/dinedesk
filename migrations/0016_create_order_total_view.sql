-- A view is a saved query that can be read like a table. This one answers
-- "what does each order cost, how much is paid, and what is still owed?"
-- The totals are CALCULATED from the lines and payments every time, never stored,
-- so they cannot drift out of step with the data.
CREATE VIEW app.order_total AS
SELECT o.order_id,
       COALESCE(lines.subtotal, 0)::numeric(12,2)                           AS subtotal,
       COALESCE(pay.paid, 0)::numeric(12,2)                                 AS paid,
       (COALESCE(lines.subtotal, 0) - COALESCE(pay.paid, 0))::numeric(12,2) AS balance
  FROM app.customer_order o
  -- Each side is summed in its OWN subquery BEFORE joining. Joining lines and
  -- payments directly would multiply rows and count money twice.
  LEFT JOIN (
         SELECT oi.order_id,
                sum(oi.quantity * (oi.unit_price + COALESCE(extras.total, 0))) AS subtotal
           FROM app.order_item oi
           LEFT JOIN (
                  SELECT order_item_id, sum(price_delta) AS total
                    FROM app.order_item_modifier
                   GROUP BY order_item_id
                ) extras USING (order_item_id)
          GROUP BY oi.order_id
       ) lines USING (order_id)
  LEFT JOIN (
         SELECT order_id,
                sum(CASE kind WHEN 'payment' THEN amount ELSE -amount END) AS paid
           FROM app.payment
          GROUP BY order_id
       ) pay USING (order_id);