-- Keep updated_at correct automatically, whoever updates the row.
CREATE FUNCTION app.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER branch_set_updated_at
  BEFORE UPDATE ON app.branch
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE TRIGGER staff_set_updated_at
  BEFORE UPDATE ON app.staff
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();