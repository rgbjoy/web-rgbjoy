import { env } from 'cloudflare:workers'
import { authorizeDashboard } from '../../server/dashboard-auth'
import { IMAGE_VARIANTS, type MediaKind } from '../../data/media'
import { parseStudioCopy, type StudioCopy } from '../../data/studio'
import { normalizePng } from '../../server/media'

const headers = { 'Cache-Control': 'no-store' }
const json = (body: unknown, status = 200) => Response.json(body, { status, headers })

async function saveStudio(form: FormData) {
  const raw = form.get('copy')
  const version = form.get('version')
  const action = form.get('portraitAction')
  const variant = IMAGE_VARIANTS.portrait[0]
  const upload = form.get(variant.file)
  if (typeof raw !== 'string' || typeof version !== 'string' || !/^\d+$/.test(version) || !Number.isSafeInteger(Number(version))) {
    return json({ error: 'Invalid Studio settings.' }, 400)
  }
  if ((action !== 'keep' && action !== 'reset' && action !== 'upload') ||
      (action === 'upload' ? !(upload instanceof File) : upload !== null)) {
    return json({ error: 'Invalid portrait selection.' }, 400)
  }
  let copy: StudioCopy
  try { copy = parseStudioCopy(JSON.parse(raw)) }
  catch (error) {
    return json({ error: error instanceof Error && error.message.startsWith('Invalid ') ? error.message : 'Invalid Studio copy.' }, 400)
  }

  let portrait: { version: string; bytes: Buffer } | undefined
  if (upload instanceof File) {
    try {
      portrait = { version: crypto.randomUUID(), bytes: normalizePng(await upload.arrayBuffer(), variant.width, variant.height) }
    } catch { return json({ error: 'Invalid portrait. Choose the image again.' }, 400) }
  }
  const key = portrait && `${portrait.version}/${variant.file}`
  try {
    if (portrait && key) await env.MEDIA.put(key, portrait.bytes, {
      httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' },
    })
    // Only publish the new image with its copy, and reject edits from stale tabs.
    const result = await env.DB.prepare(`UPDATE studio_settings SET copy = ?,
      portrait_version = CASE WHEN ? = 'keep' THEN portrait_version ELSE ? END, version = version + 1
      WHERE id = 1 AND version = ?`)
      .bind(JSON.stringify(copy), action, portrait?.version ?? null, Number(version)).run()
    if (result.meta.changes) return json({ ok: true })
    if (key) await env.MEDIA.delete([key]).catch(() => {})
    return json({ error: 'Studio changed elsewhere. Copy your edits and reload before saving.' }, 409)
  } catch (error) {
    if (key) await env.MEDIA.delete([key]).catch(() => {})
    console.error('Studio save failed', error)
    return json({ error: 'Could not save Studio. Please try again.' }, 500)
  }
}

export async function POST(request: Request) {
  if (!await authorizeDashboard(request)) return json({ error: 'Sign in to upload images.' }, 401)
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Invalid origin.' }, 403)
  const kind = new URL(request.url).searchParams.get('kind')
  if (kind !== 'icon' && kind !== 'social' && kind !== 'seo' && kind !== 'studio') return json({ error: 'Unknown image type.' }, 400)
  const reader = request.body?.getReader()
  if (!reader) return json({ error: 'Choose an image.' }, 400)
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 12 * 1024 * 1024) { await reader.cancel(); return json({ error: 'Image upload is too large.' }, 413) }
    chunks.push(value)
  }
  const normalized: { kind: MediaKind; file: string; bytes: Buffer }[] = []
  let seo: { title: string; description: string } | undefined
  try {
    const body = Buffer.concat(chunks)
    const form = await new Response(body, { headers: { 'Content-Type': request.headers.get('Content-Type') ?? '' } }).formData()
    if (kind === 'studio') return saveStudio(form)
    if (kind === 'seo') {
      const title = form.get('title'), description = form.get('description')
      if (typeof title !== 'string' || title.length > 200 || typeof description !== 'string' || description.length > 2000) return json({ error: 'Invalid SEO fields.' }, 400)
      seo = { title: title.trim(), description: description.trim() }
    }
    for (const imageKind of (kind === 'seo' ? ['icon', 'social'] : [kind]) as MediaKind[]) {
      const variants = IMAGE_VARIANTS[imageKind]
      const prefix = kind === 'seo' ? `${imageKind}:` : ''
      if (kind === 'seo' && !variants.some(variant => form.has(prefix + variant.file))) continue
      for (const variant of variants) {
        const file = form.get(prefix + variant.file)
        if (!(file instanceof File)) return json({ error: 'Missing image sizes. Select the image again.' }, 400)
        normalized.push({ kind: imageKind, file: variant.file, bytes: normalizePng(await file.arrayBuffer(), variant.width, variant.height) })
      }
    }
  } catch (error) { console.warn('Image validation failed', error instanceof Error ? error.message : 'decode error'); return json({ error: 'Invalid image. Choose a PNG, JPEG, or WebP and try again.' }, 400) }
  const version = crypto.randomUUID()
  try {
    for (const image of normalized) await env.MEDIA.put(`${version}/${image.file}`, image.bytes, { httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' } })
    const statements = [...new Set(normalized.map(image => image.kind))].map(imageKind => env.DB.prepare("INSERT INTO site_media (kind,version) VALUES (?,?) ON CONFLICT(kind) DO UPDATE SET version=excluded.version,updated_at=datetime('now')").bind(imageKind,version))
    if (seo) statements.push(env.DB.prepare("INSERT INTO seo_settings (path,title,description) VALUES ('/',?,?) ON CONFLICT(path) DO UPDATE SET title=excluded.title,description=excluded.description,updated_at=datetime('now')").bind(seo.title,seo.description))
    if (statements.length) await env.DB.batch(statements)
    return json({ ok: true, version })
  } catch (error) {
    // Only remove this failed upload; existing live images remain untouched.
    await env.MEDIA.delete(normalized.map(image => `${version}/${image.file}`)).catch(() => {})
    console.error('Image upload failed', error)
    return json({ error: 'Could not save the image. Please try again.' }, 500)
  }
}
