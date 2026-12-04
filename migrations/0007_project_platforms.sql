-- Existing projects start without platform icons until selected in the dashboard.
ALTER TABLE projects ADD COLUMN platforms TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(platforms));
