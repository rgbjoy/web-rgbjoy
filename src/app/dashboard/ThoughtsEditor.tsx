'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { infoText, validateInfoDocument } from '../data/info-document'
import { thoughtDate, type Draft, type DraftSummary, type ThoughtAction } from '../data/thoughts'
import { InfoBody } from '../utilities/InfoBody'
import reading from '../thoughts/thoughts.module.css'
import RichEditor from './RichEditor'
import SaveAction from './SaveAction'
import styles from './dashboard.module.css'

const endpoint = '/dashboard/api?section=thoughts'
const blank = JSON.stringify(validateInfoDocument({
  root: { type: 'root', children: [{ type: 'paragraph', children: [] }] },
}, 'thought'))

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' })
  if (!response.ok) {
    const data = await response.json() as { error?: string }
    throw new Error(data.error || 'Could not load thoughts.')
  }
  return await response.json() as T
}

type PendingChange = (pending: boolean) => void

export default function ThoughtsEditor({ active, onPendingChange }: { active: boolean; onPendingChange: PendingChange }) {
  const [thoughts, setThoughts] = useState<DraftSummary[] | null>(null)
  const [selected, setSelected] = useState<Draft | 'new' | null>(null)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    if (!active || selected) return
    const controller = new AbortController()
    request<DraftSummary[]>(endpoint, { signal: controller.signal })
      .then(rows => { setThoughts(rows); setError('') })
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
    return () => controller.abort()
  }, [active, selected])

  async function open(id: string) {
    setOpening(true)
    setError('')
    try { setSelected(await request<Draft>(endpoint + '&id=' + encodeURIComponent(id))) }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not open this thought.') }
    finally { setOpening(false) }
  }

  if (selected) return <Writer
    initial={selected === 'new' ? null : selected}
    onPendingChange={onPendingChange}
    onClose={() => { setSelected(null); setThoughts(null); setError('') }}
  />

  return <>
    <div className={styles.thoughtTools}>
      <button className={styles.primaryButton} disabled={opening} onClick={() => setSelected('new')}>New thought</button>
      {thoughts?.some(row => row.publishedAt !== null) && (
        <a href="/thoughts" target="_blank" rel="noopener">View thoughts ↗</a>
      )}
    </div>
    {error && <p role="alert">{error}</p>}
    {!thoughts && !error && <p>Loading thoughts…</p>}
    {thoughts?.length === 0 && <p>Write a thought and come back to it later. Drafts stay private until you publish.</p>}
    <ul className={styles.thoughtList}>
      {thoughts?.map(row => <li key={row.id}>
        <button disabled={opening} onClick={() => open(row.id)}>
          <span>{row.title || 'Untitled'}</span>
          <small>{!row.publishedAt ? 'Draft' : row.hasChanges ? 'Unpublished edits' : 'Published'}</small>
          <time dateTime={new Date(row.updatedAt).toISOString()}>{thoughtDate(row.updatedAt)}</time>
        </button>
      </li>)}
    </ul>
  </>
}

function Writer({ initial, onClose, onPendingChange }: {
  initial: Draft | null
  onClose: () => void
  onPendingChange: PendingChange
}) {
  const [saved, setSaved] = useState(initial)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [body, setBody] = useState(initial?.body ?? blank)
  const [busy, setBusy] = useState<ThoughtAction | null>(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(false)
  const writing = useRef(false)

  // Strip editor-only fields before comparing, including after undo or reload.
  const content = useMemo(() => {
    try {
      const document = validateInfoDocument(JSON.parse(body), 'thought')
      return { document, text: infoText(document.root).trim(), json: JSON.stringify(document) }
    } catch { return null }
  }, [body])
  const trimmed = title.trim()
  const dirty = trimmed !== (saved?.title ?? '') || content?.json !== (saved?.body ?? blank)
  const published = Boolean(saved?.publishedAt)
  const canSave = dirty && !!content && !!(trimmed || content.text)
  const canPublish = !!trimmed && !!content?.text && (!published || dirty || !!saved?.hasChanges)
  const pending = dirty || !!busy

  useEffect(() => {
    onPendingChange(pending)
    if (!pending) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); onPendingChange(false) }
  }, [pending, onPendingChange])

  const write = useCallback(async (action: ThoughtAction) => {
    if (writing.current) return
    writing.current = true
    setBusy(action)
    setError('')
    try {
      const result = await request<DraftSummary | { deleted: true }>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'thought', action, id: saved?.id ?? null, version: saved?.version ?? 0,
          title: trimmed, document: content?.document,
        }),
      })
      if ('deleted' in result) { onClose(); return }
      // Only advance the saved snapshot. The writer may have continued typing.
      setSaved({ ...result, body: action === 'unpublish' ? saved!.body : content!.json })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save. Try again.')
    } finally {
      writing.current = false
      setBusy(null)
    }
  }, [content, saved, trimmed, onClose])

  useEffect(() => {
    if (!canSave || busy || error) return
    const timer = window.setTimeout(() => void write('save'), 1500)
    return () => window.clearTimeout(timer)
  }, [canSave, busy, error, write])

  const status = error || (!content ? 'Use up to 50,000 characters and simplify formatting.'
    : busy ? (busy === 'publish' ? 'Publishing…' : 'Saving…')
    : dirty ? (canSave ? 'Unsaved changes' : 'Add a title or some text.')
    : published ? (saved?.hasChanges ? 'Draft saved. The live post is unchanged.' : 'Published')
    : saved ? 'Draft saved' : 'Drafts save automatically.')

  return <>
    <div className={styles.thoughtTools}>
      <button disabled={!!busy} onClick={() => {
        if (!dirty || window.confirm('Leave without saving your latest edits?')) onClose()
      }}>← All thoughts</button>
      {published && <a href={'/thoughts/' + saved?.slug} target="_blank" rel="noopener">View post ↗</a>}
      <button disabled={!content && !preview} aria-pressed={preview} onClick={() => setPreview(!preview)}>
        {preview ? 'Edit' : 'Preview'}
      </button>
    </div>
    <div className={`${styles.editor} ${styles.writer}`} hidden={preview}>
      <label>Title
        <input value={title} maxLength={160} placeholder="Untitled" autoFocus={!initial}
          onChange={event => { setTitle(event.target.value); setError('') }} />
      </label>
      <RichEditor label="Body" value={body} onChange={value => { setBody(value); setError('') }} />
    </div>
    {preview && content && <article className={styles.thoughtPreview}>
      <h3>{trimmed || 'Untitled'}</h3>
      <div className={reading.body}><InfoBody node={content.document.root} /></div>
    </article>}
    {saved && <div className={styles.thoughtTools}>
      {published
        ? <button disabled={!!busy || dirty} onClick={() => {
            if (window.confirm('Remove this post from the site and keep the draft?')) void write('unpublish')
          }}>Unpublish</button>
        : <button className={styles.deleteButton} disabled={!!busy} onClick={() => {
            if (window.confirm('Permanently delete this draft?')) void write('delete')
          }}>Delete draft</button>}
    </div>}
    <SaveAction>
      <button disabled={!!busy || !canSave} onClick={() => void write('save')}>Save draft</button>
      <button className={styles.primaryButton} disabled={!!busy || !canPublish} onClick={() => void write('publish')}>
        {published ? 'Publish changes' : 'Publish'}
      </button>
      <span role={error ? 'alert' : 'status'}>{status}</span>
    </SaveAction>
  </>
}
