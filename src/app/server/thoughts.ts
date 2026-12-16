import { env } from 'cloudflare:workers'
import { cache } from 'react'
import { infoText, validateInfoDocument } from '../data/info-document'
import type { Draft, DraftSummary, ThoughtSummary } from '../data/thoughts'

// Public queries can only see the projection from the last explicit publish.
export const getThoughts = cache(async () => {
  const { results } = await env.DB.prepare(
    'SELECT slug, title, excerpt, publishedAt FROM published_thoughts ORDER BY publishedAt DESC, slug',
  ).all<ThoughtSummary>()
  return results
})

export const getThought = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null
  return env.DB.prepare('SELECT * FROM published_thoughts WHERE slug = ?')
    .bind(slug).first<ThoughtSummary & { body: string }>()
})

// Only called by the authenticated dashboard API. Never include these rows
// in the portfolio provider, the site cache, or a public RSC payload.
const summary = `id, version, title, updated_at AS updatedAt, slug, published_at AS publishedAt,
  (published_at IS NOT NULL AND (title <> published_title OR body <> published_body)) AS hasChanges`

export async function readDrafts(id: string | null) {
  if (id !== null) {
    return env.DB.prepare(`SELECT ${summary}, body FROM thoughts WHERE id = ?`).bind(id).first<Draft>()
  }
  const { results } = await env.DB.prepare(
    `SELECT ${summary} FROM thoughts ORDER BY updated_at DESC, id`,
  ).all<DraftSummary>()
  return results
}

export async function writeThought(input: Record<string, unknown>) {
  const { id, version, action } = input
  if (id !== null && (typeof id !== 'string' || !id || id.length > 64)) throw new Error('Invalid thought ID.')
  const creating = id === null
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || (creating ? version !== 0 : version < 1)) {
    throw new Error('Invalid thought or version.')
  }
  const now = Date.now()
  if (action === 'delete' && !creating) {
    const result = await env.DB.prepare('DELETE FROM thoughts WHERE id=? AND version=? AND published_at IS NULL')
      .bind(id, version).run()
    return result.meta.changes ? { deleted: true } : null
  }
  if (action === 'unpublish' && !creating) {
    return env.DB.prepare(`UPDATE thoughts SET published_at=NULL, published_title=NULL,
      published_body=NULL, published_excerpt=NULL, updated_at=?, version=version+1
      WHERE id=? AND version=? AND published_at IS NOT NULL RETURNING ${summary}`)
      .bind(now, id, version).first<DraftSummary>()
  }
  if (action !== 'save' && action !== 'publish') throw new Error('Invalid thought action.')
  if (typeof input.title !== 'string' || input.title.length > 160) throw new Error('Invalid title. Use up to 160 characters.')
  const title = input.title.trim()
  const document = validateInfoDocument(input.document, 'thought')
  const text = infoText(document.root).trim()
  if (!text && !title) throw new Error('Invalid draft. Add a title or some text.')
  const body = JSON.stringify(document)
  if (body.length > 400000) throw new Error('Invalid thought. Reduce the amount of formatting.')

  const thoughtId = creating ? crypto.randomUUID() : id
  const fields = ['title', 'body', 'updated_at']
  const values: (string | number)[] = [title, body, now]
  const expressions = ['?', '?', '?']
  if (action === 'publish') {
    if (!title || !text) throw new Error('Invalid thought. Add a title and text before publishing.')
    const base = title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, '') || 'thought'
    const plain = text.replace(/\s+/g, ' ')
    const excerpt = plain.length > 160 ? plain.slice(0, 157).trimEnd() + '…' : plain
    const slug = 'CASE WHEN EXISTS (SELECT 1 FROM thoughts WHERE slug=?) THEN ? ELSE ? END'
    fields.push('published_title', 'published_body', 'published_excerpt', 'published_at', 'slug')
    expressions.push('?', '?', '?', creating ? '?' : 'COALESCE(published_at, ?)',
      creating ? slug : `COALESCE(slug, ${slug})`)
    values.push(title, body, excerpt, now, base, `${base}-${thoughtId.slice(0, 8)}`, base)
  }

  // Only the fixed column names above enter the SQL. A stale editor cannot
  // overwrite a newer save, resurrect a deletion, or accidentally republish.
  const query = creating
    ? env.DB.prepare(`INSERT INTO thoughts (id, ${fields.join(', ')})
        VALUES (?, ${expressions.join(', ')}) RETURNING ${summary}`).bind(thoughtId, ...values)
    : env.DB.prepare(`UPDATE thoughts SET ${fields.map((field, i) => field + '=' + expressions[i]).join(', ')},
        version=version+1 WHERE id=? AND version=? RETURNING ${summary}`).bind(...values, thoughtId, version)
  return query.first<DraftSummary>()
}
