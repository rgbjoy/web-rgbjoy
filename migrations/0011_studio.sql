-- A null copy uses the original Studio text until the owner first saves it.
CREATE TABLE studio_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  copy TEXT CHECK (copy IS NULL OR json_valid(copy)),
  portrait_version TEXT,
  version INTEGER NOT NULL DEFAULT 0
);

INSERT INTO studio_settings (id) VALUES (1);

CREATE TRIGGER studio_cache_update AFTER UPDATE ON studio_settings
BEGIN
  UPDATE content_revision SET revision = revision + 1 WHERE id = 1;
END;
