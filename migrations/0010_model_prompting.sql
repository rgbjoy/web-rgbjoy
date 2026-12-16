-- Preserve dashboard edits to the bio, contact link, and search descriptions.
UPDATE site_info
SET lead = 'Hi, I''m Tom Fletcher, a former software engineer turned AI agent prompter and consultant. I know how different models work and how to prompt them effectively.',
    invite = '',
    link_label = 'Contact me',
    updated_at = datetime('now')
WHERE id = 1 AND author = 'Tom Fletcher' AND body IS NULL
  AND lead = 'Hi, I''m Tom Fletcher, a former software engineer turned AI agent prompter and consultant.'
  AND invite = 'If you''d like to work together,' AND link_label = 'contact me';

UPDATE seo_settings
SET description = 'Tom Fletcher is a former software engineer turned AI agent prompter and consultant. He helps teams choose the right AI model and prompt it effectively.',
    updated_at = datetime('now')
WHERE path IN ('/', '/directory')
  AND description = 'Tom Fletcher is a former software engineer turned AI agent prompter and consultant. He helps teams write prompts and check the code their agents produce.';
