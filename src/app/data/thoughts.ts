export type ThoughtSummary = {
  slug: string
  title: string
  excerpt: string
  publishedAt: number
}

export type DraftSummary = {
  id: string
  version: number
  title: string
  updatedAt: number
  slug: string | null
  publishedAt: number | null
  hasChanges: number
}

export type Draft = DraftSummary & { body: string }
export type ThoughtAction = 'save' | 'publish' | 'unpublish' | 'delete'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
})

export function thoughtDate(timestamp: number) {
  return dateFormat.format(timestamp)
}
