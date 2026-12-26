-- Each item uses an explicit number of integer increments per recipe unit.
CREATE TABLE pantry_items (
  owner TEXT NOT NULL,
  ingredient_id TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (length(unit) > 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 0 AND 9007199254740991),
  per_unit INTEGER NOT NULL CHECK (per_unit BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY (owner, ingredient_id, unit),
  UNIQUE (owner, ingredient_id, unit, per_unit)
) STRICT;

CREATE TABLE inventory_movements (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  line_id TEXT NOT NULL,
  ingredient_id TEXT NOT NULL,
  unit TEXT NOT NULL,
  delta INTEGER NOT NULL CHECK (delta BETWEEN -9007199254740991 AND -1),
  per_unit INTEGER NOT NULL,
  PRIMARY KEY (owner, id),
  UNIQUE (owner, session_id, line_id),
  FOREIGN KEY (owner, session_id) REFERENCES cooking_history (owner, session_id),
  FOREIGN KEY (owner, ingredient_id, unit, per_unit)
    REFERENCES pantry_items (owner, ingredient_id, unit, per_unit)
) STRICT;

-- A duplicate ignored by SQLite must never trigger a second debit.
CREATE TRIGGER debit_stock AFTER INSERT ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'unconfirmed consumption')
    WHERE NOT EXISTS (SELECT 1 FROM cooking_history
      WHERE owner = NEW.owner AND session_id = NEW.session_id AND consume_pantry = 1);
  UPDATE pantry_items SET quantity = quantity + NEW.delta
    WHERE owner = NEW.owner AND ingredient_id = NEW.ingredient_id
      AND unit = NEW.unit AND per_unit = NEW.per_unit AND quantity >= -NEW.delta;
  SELECT RAISE(ABORT, 'pantry conflict') WHERE changes() != 1;
END;

CREATE TRIGGER immutable_movement BEFORE UPDATE ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'immutable movement');
END;

CREATE TRIGGER retain_movement BEFORE DELETE ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'immutable movement');
END;

PRAGMA user_version = 2;
