import { SITE } from "../data/site"
import { env } from 'cloudflare:workers'
import { cache } from 'react'
import { applyContentSettings, type ContentSetting, type SeoSetting, type StoredProject, type SiteInfo, type CatalogEntry } from '../data/content'
import { parseProjectPlatforms } from '../data/platforms'
import { defaultStudioCopy, type StudioSettings } from '../data/studio'

async function readSettings() {
  const [content, seo, projects, info, media, studio] = await env.DB.batch([
    env.DB.prepare('SELECT id, hidden, title, description FROM content_settings'),
    env.DB.prepare("SELECT path, title, description FROM seo_settings WHERE path = '/'"),
    env.DB.prepare('SELECT * FROM projects ORDER BY position, id'),
    env.DB.prepare('SELECT author, email, lead, invite, link_label, body, available_for_work FROM site_info WHERE id = 1'),
    env.DB.prepare('SELECT kind, version FROM site_media'),
    env.DB.prepare('SELECT copy, portrait_version AS portraitVersion, version FROM studio_settings WHERE id = 1'),
  ])
  if (!info.results[0]) throw new Error('Site info is missing; apply D1 migrations')
  const siteInfo = info.results[0] as SiteInfo
  const row = studio.results[0] as { copy: string | null; portraitVersion: string | null; version: number }
  if (!row) throw new Error('Studio settings are missing; apply D1 migrations')
  const studioSettings: StudioSettings = {
    copy: row.copy ? JSON.parse(row.copy) : defaultStudioCopy(siteInfo.author),
    portraitVersion: row.portraitVersion,
    version: row.version,
  }
  return {
    media: media.results as { kind: 'icon' | 'social'; version: string }[],
    content: content.results as ContentSetting[], seo: seo.results as SeoSetting[],
    projects: (projects.results as (Omit<StoredProject, 'technologies' | 'platforms'> & { technologies: string; platforms?: string | null })[]).map(row => ({ ...row, technologies: JSON.parse(row.technologies) as string[], platforms: parseProjectPlatforms(row.platforms) })),
    info: siteInfo,
    studio: studioSettings,
  }
}

type Settings = Awaited<ReturnType<typeof readSettings>>

// Check visibility in the existing primary read. Publishing a thought does
// not change the revision of the cached portfolio settings.
const getContentState = cache(async () => {
  const state = await env.DB.prepare(
    'SELECT revision, EXISTS(SELECT 1 FROM published_thoughts) AS hasThoughts FROM content_revision WHERE id = 1',
  ).first<{ revision: number; hasThoughts: number }>()
  if (!state) throw new Error('Content revision is missing; apply D1 migrations')
  return state
})

export async function hasPublishedThoughts() {
  return Boolean((await getContentState()).hasThoughts)
}

// React deduplicates reads during a server render. Cloudflare's named cache
// shares snapshots between requests in a location; D1 supplies the global key.
export const getSettings = cache(async (): Promise<Settings> => {
  const state = await getContentState()
  let storage: Cache | undefined
  const key = new Request(new URL(`/__content-cache/schema-4/${state.revision}`, env.MEDIA_PUBLIC_URL))
  try {
    // A named cache is internal, separate from public HTTP response caching.
    storage = await caches.open('rgbjoy-content-v1')
    const hit = await storage.match(key)
    if (hit) return await hit.json() as Settings
  } catch { console.warn('Content cache read unavailable; reading D1') }
  const settings = await readSettings()
  if (storage) {
    try {
      await storage.put(key, Response.json(settings, { headers: { 'Cache-Control': 'public, max-age=3600' } }))
    } catch { console.warn('Content cache write unavailable; using D1 result') }
  }
  return settings
})
export async function getInfo(settings?: Settings) { return (settings ?? await getSettings()).info }
export async function getPublicCatalog(snapshot?: Settings): Promise<CatalogEntry[]> {
  const settings = snapshot ?? await getSettings()
  return [
    ...settings.projects.filter(project => !project.hidden).map(project => ({
      id: project.id, kind: 'project' as const, title: project.title, url: project.url,
      year: project.year, description: project.description || null, technologies: project.technologies, platforms: project.platforms, keywords: [],
    })),
    ...applyContentSettings(settings.content),
  ]
}
export async function getSeo(settings?: Settings) {
  const setting = (settings ?? await getSettings()).seo.find(row => row.path === '/')
  return { title: setting?.title || SITE.title, description: setting?.description || SITE.description }
}
