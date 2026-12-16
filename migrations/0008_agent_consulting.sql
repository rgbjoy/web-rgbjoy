-- Only replace the previous introduction. Keep the contact link and any edited bio.
UPDATE site_info
SET lead = 'Hi, I''m Tom Fletcher, a former software engineer turned AI agent prompter and consultant.',
    updated_at = datetime('now')
WHERE id = 1 AND author = 'Tom Fletcher' AND body IS NULL
  AND lead = 'Hi, I''m Tom Fletcher. I love engineering, designing, and dreaming up amazing things for the web.';

-- The dashboard has a shorter title than the original seed. Match the fields
-- independently so a custom title or description survives the other update.
UPDATE seo_settings
SET title = 'Tom Fletcher — AI agent prompter and consultant',
    updated_at = datetime('now')
WHERE path = '/' AND title IN (
  'Tom Fletcher — full-stack engineer and creative developer',
  'Tom Fletcher is a full-stack engineer and creative developer who designs and builds for the web, from client sites and product systems to shader experiments. Available for new work.'
);

UPDATE seo_settings
SET description = 'Tom Fletcher is a former software engineer turned AI agent prompter and consultant. He helps teams write prompts and check the code their agents produce.',
    updated_at = datetime('now')
WHERE path IN ('/', '/directory') AND description IN (
  'Tom Fletcher is a fullstack engineer who architects and designs for the web — client sites, product systems, and shader experiments. Available for new work.',
  'Tom Fletcher is a full-stack engineer and creative developer who designs and builds for the web, from client sites and product systems to shader experiments. Available for new work.'
);
