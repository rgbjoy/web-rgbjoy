import type { MetadataRoute } from 'next'
import { getPublicCatalog } from './server/content'
import { getThoughts } from './server/thoughts'
import { ESTIMATE_PATH, SITE } from './data/site'

// A publish or unpublish changes the URL list without a new deployment.
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [entries, thoughts] = await Promise.all([getPublicCatalog(), getThoughts()])
  return ['/', '/studio', ESTIMATE_PATH, '/directory', ...(thoughts.length ? ['/thoughts'] : []), ...thoughts.map(post => '/thoughts/' + post.slug),
    ...entries.filter((entry) => entry.kind === 'experiment').map((entry) => new URL(entry.url).pathname)].map((path) => ({
    url: new URL(path, SITE.url).href,
  }))
}
