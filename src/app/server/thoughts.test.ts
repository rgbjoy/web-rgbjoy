import { afterEach, beforeEach, expect, test } from 'vitest'
import { database, testEnv } from '../../../tests/cloudflare-env'
import { GET, POST } from '../dashboard/api/route'
import type { DraftSummary } from '../data/thoughts'
import sitemap from '../sitemap'
import { hasPublishedThoughts } from './content'
import { createSession, SESSION_COOKIE } from './dashboard-auth'
import { getThought, getThoughts } from './thoughts'

const origin = 'https://rgbjoy.com'
const api = origin + '/dashboard/api?section=thoughts'
const document = (text: string) => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text, format: 1 }] }] },
})
const fresh = { title: 'The first thought', id: null, version: 0, document: document('Private notes') }
let cookie: string

beforeEach(async () => {
  testEnv.DASHBOARD_PASSWORD_HASH = 'configured-for-session-test'
  testEnv.DASHBOARD_SESSION_SECRET = 'test-session-secret-thirty-two-characters-long'
  cookie = SESSION_COOKIE + '=' + await createSession()
})
afterEach(() => {
  database.exec('DELETE FROM thoughts')
  testEnv.DASHBOARD_PASSWORD_HASH = ''
  testEnv.DASHBOARD_SESSION_SECRET = ''
})

function write(action: string, fields: object, source = origin, session = cookie) {
  return POST(new Request(api, {
    method: 'POST', headers: { Origin: source, Cookie: session, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...fields, type: 'thought', action }),
  }))
}
async function save(action: string, fields: object) {
  const response = await write(action, fields)
  expect(response.ok).toBe(true)
  return await response.json() as DraftSummary
}
function read(id = '') {
  return GET(new Request(api + (id ? '&id=' + id : ''), { headers: { Cookie: cookie } }))
}
async function publishedUrls() {
  return (await sitemap()).map(({ url }) => url).filter(url => url.startsWith(origin + '/thoughts'))
}

test('the archive appears with the first published thought and disappears with the last', async () => {
  expect(await hasPublishedThoughts()).toBe(false)
  expect(await publishedUrls()).toEqual([])
  const draft = await save('save', fresh)
  expect(await hasPublishedThoughts()).toBe(false)
  const first = await save('publish', { ...draft, document: fresh.document })
  expect(await hasPublishedThoughts()).toBe(true)
  const second = await save('publish', { ...fresh, title: 'Another thought' })
  await save('unpublish', first)
  expect(await hasPublishedThoughts()).toBe(true)
  expect(await publishedUrls()).toEqual([origin + '/thoughts', origin + '/thoughts/another-thought'])
  await save('unpublish', second)
  expect(await hasPublishedThoughts()).toBe(false)
  expect(await publishedUrls()).toEqual([])
})

test('only the signed-in dashboard can read or change drafts', async () => {
  expect((await GET(new Request(api))).status).toBe(401)
  expect((await write('save', fresh, origin, '')).status).toBe(401)
  expect((await write('publish', fresh, 'https://example.org')).status).toBe(403)
  const draft = await save('save', fresh)
  expect((await GET(new Request(api + '&id=' + draft.id))).status).toBe(401)
  const list = await read()
  expect(list.headers.get('Cache-Control')).toContain('no-store')
  expect(await list.json()).toEqual([draft])
  const stored = await (await read(draft.id)).json() as { body: string }
  expect(stored.body).toContain('Private notes')
  expect(await getThoughts()).toEqual([])
  expect(await getThought('the-first-thought')).toBeNull()
  expect(await publishedUrls()).toEqual([])
})

test('draft revisions stay private across publishing, editing, unpublishing and deletion', async () => {
  const draft = await save('save', fresh)
  const post = await save('publish', { ...draft, document: document('First public version') })
  const slug = 'the-first-thought'
  expect(post.slug).toBe(slug)
  expect(await publishedUrls()).toEqual([origin + '/thoughts', origin + '/thoughts/' + slug])
  expect((await write('delete', post)).status).toBe(409)
  const edit = await save('save', { ...post, title: 'Changed title', document: document('Still private') })
  expect(edit.hasChanges).toBe(1)
  expect(await getThoughts()).toEqual([{
    slug, title: fresh.title, excerpt: 'First public version', publishedAt: post.publishedAt,
  }])
  const publicPost = await getThought(slug)
  expect(publicPost?.body).toContain('First public version')
  expect(JSON.stringify(publicPost)).not.toContain('Still private')
  expect((await write('publish', { ...post, document: document('Old tab') })).status).toBe(409)
  expect((await write('unpublish', post)).status).toBe(409)
  const update = await save('publish', { ...edit, document: document('Second public version') })
  expect(update).toMatchObject({ slug, hasChanges: 0, publishedAt: post.publishedAt })
  expect(await getThought(slug)).toMatchObject({ title: 'Changed title', excerpt: 'Second public version' })
  const hidden = await save('unpublish', update)
  expect(await getThought(slug)).toBeNull()
  expect(await publishedUrls()).toEqual([])
  expect(await (await read(hidden.id)).text()).toContain('Second public version')
  const again = await save('publish', { ...hidden, document: document('One more edit') })
  expect(again.slug).toBe(slug)
  const removed = await save('unpublish', again)
  expect((await write('delete', removed)).ok).toBe(true)
  expect((await read(hidden.id)).status).toBe(404)
  expect((await write('save', { ...removed, document: fresh.document })).status).toBe(409)
})

test('publish requires a title and text, and validates rich text before saving', async () => {
  const partial = { ...fresh, title: '' }
  expect((await write('save', partial)).ok).toBe(true)
  expect((await write('publish', partial)).status).toBe(400)
  expect((await write('publish', { ...fresh, document: document(' ') })).status).toBe(400)
  expect((await write('save', { ...fresh, document: document('a'.repeat(50001)) })).status).toBe(400)
  const unsafe = { root: { type: 'root', children: [{ type: 'paragraph', children: [
    { type: 'link', url: 'javascript:alert(1)', children: [{ type: 'text', text: 'Click' }] },
  ] }] } }
  expect((await write('save', { ...fresh, document: unsafe })).status).toBe(400)
  expect((await write('publish', { ...fresh, document: unsafe })).status).toBe(400)
  expect(await getThoughts()).toEqual([])
})

test('posts with matching titles have distinct links, even after one is taken down', async () => {
  const first = await save('publish', fresh)
  await save('unpublish', first)
  const other = await save('publish', fresh)
  expect(other.slug).toMatch(/^the-first-thought-[a-f0-9]{8}$/)
  expect(other.slug).not.toBe(first.slug)
  expect(await getThought(first.slug!)).toBeNull()
  expect(await getThought(other.slug!)).toMatchObject({ title: fresh.title })
})
