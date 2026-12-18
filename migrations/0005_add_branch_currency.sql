-- Each branch prices its menu in one currency (ISO 4217 code such as ETB, AUD, USD).
-- Existing rows receive the default; later inserts can set their own.
ALTER TABLE app.branch
  ADD COLUMN currency text NOT NULL DEFAULT 'USD',
  ADD CONSTRAINT branch_currency_format_ck CHECK (currency ~ '^[A-Z]{3}$');

COMMENT ON COLUMN app.branch.currency IS 'ISO 4217 currency code for all prices at this branch.';