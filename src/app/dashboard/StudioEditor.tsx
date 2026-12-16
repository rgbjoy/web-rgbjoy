'use client'

import { useState } from 'react'
import { STUDIO_LIMITS, trimStudioCopy, type StudioSettings } from '../data/studio'
import { TabForm } from './Editors'
import ImageUpload from './ImageUploads'
import styles from './dashboard.module.css'

export default function StudioEditor({ studio, saved }: { studio: StudioSettings; saved: () => void }) {
  const [copy, setCopy] = useState(studio.copy)
  const [portrait, setPortrait] = useState<FormData>()
  const [reset, setReset] = useState(false)
  const [processing, setProcessing] = useState(false)
  const action = portrait ? 'upload' : reset ? 'reset' : 'keep'
  const text = JSON.stringify(trimStudioCopy(copy))

  function editService(index: number, field: 'title' | 'text', value: string) {
    setCopy(current => ({
      ...current,
      services: current.services.map((service, i) => i === index ? { ...service, [field]: value } : service),
    }))
  }

  async function submit(data: FormData) {
    data.set('copy', text)
    data.set('version', String(studio.version))
    data.set('portraitAction', action)
    portrait?.forEach((value, key) => data.set(key, value))
    const response = await fetch('/dashboard/media?kind=studio', { method: 'POST', body: data })
    if (!response.ok) throw new Error(((await response.json()) as { error?: string }).error || 'Could not save Studio.')
  }

  return <TabForm saved={saved} changeKey={text + action} processing={processing} submit={submit}>
    <div className={styles.toolbar}>
      <h3>Overview</h3>
      <a href="/studio" target="_blank" rel="noopener">View Studio ↗</a>
    </div>
    <label>Headline
      <textarea required rows={2} maxLength={STUDIO_LIMITS.headline} value={copy.headline}
        onChange={event => setCopy({ ...copy, headline: event.target.value })} />
    </label>
    <label>Introduction
      <textarea required rows={3} maxLength={STUDIO_LIMITS.intro} value={copy.intro}
        onChange={event => setCopy({ ...copy, intro: event.target.value })} />
    </label>
    <label>Contact button text
      <input required maxLength={STUDIO_LIMITS.contactLabel} value={copy.contactLabel}
        onChange={event => setCopy({ ...copy, contactLabel: event.target.value })} />
    </label>
    <section className={styles.studioServices}>
      <h3>Services</h3>
      {copy.services.map((service, index) => (
        <fieldset key={service.id} aria-label={`Service ${index + 1}`}>
          <label>Title
            <input required maxLength={STUDIO_LIMITS.title} value={service.title}
              onChange={event => editService(index, 'title', event.target.value)} />
          </label>
          <label>Description
            <textarea required rows={2} maxLength={STUDIO_LIMITS.text} value={service.text}
              onChange={event => editService(index, 'text', event.target.value)} />
          </label>
        </fieldset>
      ))}
    </section>
    <ImageUpload kind="portrait" onBusy={setProcessing}
      current={studio.portraitVersion && !reset ? { kind: 'portrait', version: studio.portraitVersion } : undefined}
      onChange={data => { setPortrait(data); if (data) setReset(false) }} />
    {studio.portraitVersion && !portrait && <button type="button" disabled={processing} onClick={() => setReset(!reset)}>
      {reset ? 'Undo restore' : 'Restore original portrait'}
    </button>}
  </TabForm>
}
