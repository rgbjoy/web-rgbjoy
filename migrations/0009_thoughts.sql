-- Draft saves only touch the working copy. Publishing swaps the public fields
-- together in one write. Keep the slug reserved even while unpublished.
CREATE TABLE thoughts (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  body TEXT NOT NULL CHECK (json_valid(body)),
  updated_at INTEGER NOT NULL,
  slug TEXT UNIQUE,
  published_at INTEGER,
  published_title TEXT,
  published_body TEXT CHECK (published_body IS NULL OR json_valid(published_body)),
  published_excerpt TEXT,
  CHECK (published_at IS NULL OR (
    slug IS NOT NULL AND published_title IS NOT NULL AND
    published_body IS NOT NULL AND published_excerpt IS NOT NULL
  ))
);

CREATE INDEX thoughts_by_date ON thoughts (published_at DESC, slug) WHERE published_at IS NOT NULL;

CREATE VIEW published_thoughts AS
SELECT slug, published_title AS title, published_body AS body,
       published_excerpt AS excerpt, published_at AS publishedAt
FROM thoughts WHERE published_at IS NOT NULL;
