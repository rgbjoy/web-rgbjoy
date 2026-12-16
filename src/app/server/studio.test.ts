import { PNG } from 'pngjs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { database, mediaObjects, mediaState, testEnv } from '../../../tests/cloudflare-env'
import { GET as dashboard } from '../dashboard/api/route'
import { POST } from '../dashboard/media/route'
import { IMAGE_VARIANTS, portraitUrl } from '../data/media'
import { defaultStudioCopy, type StudioSettings } from '../data/studio'
import { GET as getGuide } from '../llms.txt/route'
import { GET as getPrompt } from '../prompt.md/route'
import { getSettings } from './content'
import { createSession, SESSION_COOKIE } from './dashboard-auth'

const origin = 'https://rgbjoy.com'
const variant = IMAGE_VARIANTS.portrait[0]
const copy = {
  ...defaultStudioCopy('Tom Fletcher'),
  headline: 'A new headline.\nSecond line.',
  intro: 'A new introduction.',
  contactLabel: 'Send a note',
  services: defaultStudioCopy('Tom Fletcher').services.map(row => ({ ...row, title: 'New ' + row.id, text: 'About ' + row.id })),
}
let cookie: string

beforeEach(async () => {
  testEnv.DASHBOARD_PASSWORD_HASH = 'configured-for-session-test'
  testEnv.DASHBOARD_SESSION_SECRET = 'test-session-secret-thirty-two-characters-long'
  cookie = SESSION_COOKIE + '=' + await createSession()
})

afterEach(() => {
  database.exec('UPDATE studio_settings SET copy=NULL, version=0, portrait_version=NULL')
  mediaState.fail = false
  mediaObjects.clear()
  testEnv.DASHBOARD_PASSWORD_HASH = ''
  testEnv.DASHBOARD_SESSION_SECRET = ''
  vi.restoreAllMocks()
})

function form(version = 0, action = 'keep') {
  const data = new FormData()
  data.set('version', String(version))
  data.set('copy', JSON.stringify(copy))
  data.set('portraitAction', action)
  if (action === 'upload') {
    const image = new PNG({ width: variant.width, height: variant.height })
    image.data.fill(185)
    data.set(variant.file, new Blob([Uint8Array.from(PNG.sync.write(image))], { type: 'image/png' }), variant.file)
  }
  return data
}

function save(body: FormData, session = cookie, source = origin) {
  return POST(new Request(origin + '/dashboard/media?kind=studio', {
    method: 'POST', headers: { Cookie: session, Origin: source }, body,
  }))
}

test('Studio edits require owner access, five known services and valid text and images', async () => {
  expect((await save(form(), '')).status).toBe(401)
  expect((await save(form(), cookie, 'https://example.org')).status).toBe(403)
  const original = (await getSettings()).studio
  expect(original.copy).toEqual(defaultStudioCopy('Tom Fletcher'))
  for (const fields of [
    { headline: ' ' }, { intro: 'x'.repeat(501) }, { contactLabel: null }, { services: [] },
    { services: copy.services.toReversed() },
    { services: copy.services.map(row => ({ ...row, title: '' })) },
  ]) {
    const data = form()
    data.set('copy', JSON.stringify({ ...copy, ...fields }))
    expect((await save(data)).status).toBe(400)
  }
  const invalid = form()
  invalid.set('portraitAction', 'upload')
  expect((await save(invalid)).status).toBe(400)
  invalid.set(variant.file, new Blob(['not a PNG']), variant.file)
  expect((await save(invalid)).status).toBe(400)
  expect((await getSettings()).studio).toEqual(original)
  expect(mediaObjects.size).toBe(0)
})

test('one save publishes copy and portrait to the site and guides, keeping pricing separate', async () => {
  const starting = await getSettings()
  const pricing = (await (await getGuide()).text()).split('### Website and app starting prices')[1]
  expect((await save(form(0, 'upload'))).status).toBe(200)
  const studio = (await getSettings()).studio
  expect(studio).toMatchObject({ version: 1, copy, portraitVersion: expect.any(String) })
  const path = portraitUrl(studio.portraitVersion)
  expect(mediaObjects.has(path.slice('/media/'.length))).toBe(true)
  const response = await dashboard(new Request(origin + '/dashboard/api', { headers: { Cookie: cookie } }))
  expect((await response.json() as { studio: StudioSettings }).studio).toEqual(studio)
  for (const guide of [getGuide, getPrompt]) {
    const text = await (await guide()).text()
    for (const field of [copy.headline, copy.intro, copy.contactLabel, path, ...copy.services.flatMap(row => [row.title, row.text])]) {
      expect(text).toContain(field)
    }
    expect(text).not.toContain(starting.studio.copy.intro)
    expect(text).toContain(pricing)
  }
  const update = form(1)
  update.set('copy', JSON.stringify({ ...copy, headline: '  Text only  ' }))
  expect((await save(update)).status).toBe(200)
  expect((await getSettings()).studio).toMatchObject({ portraitVersion: studio.portraitVersion, copy: { headline: 'Text only' } })
  expect((await save(form(1, 'upload'))).status).toBe(409)
  expect(mediaObjects.size).toBe(1)
  expect((await getSettings()).studio.version).toBe(2)
  expect((await save(form(2, 'reset'))).status).toBe(200)
  const restored = await getSettings()
  expect(portraitUrl(restored.studio.portraitVersion)).toBe('/portrait.webp')
  expect(restored.media).toEqual(starting.media)
  expect(restored.info).toEqual(starting.info)
})

test('an upload failure keeps the last published copy and portrait together', async () => {
  expect((await save(form(0, 'upload'))).status).toBe(200)
  const original = (await getSettings()).studio
  const data = form(1, 'upload')
  data.set('copy', JSON.stringify({ ...copy, intro: 'Do not publish this.' }))
  mediaState.fail = true
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect((await save(data)).status).toBe(500)
  expect((await getSettings()).studio).toEqual(original)
  expect(mediaObjects.size).toBe(1)
})
