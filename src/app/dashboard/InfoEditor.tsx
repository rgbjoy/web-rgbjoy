'use client'
import { useId, useState, type FormEvent } from 'react'
import * as Checkbox from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import type { SiteInfo } from '../data/content'
import RichEditor from './RichEditor'
import { infoDocument, validateInfoDocument } from '../data/info-document'
import { SITE } from '../data/site'
import { saveRecord } from './Editors'
import SaveAction from './SaveAction'
import styles from './dashboard.module.css'

function fingerprint(document: string) {
  try { return JSON.stringify(validateInfoDocument(JSON.parse(document))) }
  catch { return document } // Invalid/empty edits must still be editable and report validation on save.
}

export default function InfoEditor({ info, saved }: { info: SiteInfo; saved: () => void }) {
  const formId = useId()
  const [document, setDocument] = useState(() => JSON.stringify(infoDocument(info)))
  const [availableForWork, setAvailableForWork] = useState(Boolean(info.available_for_work))
  const [savedKey, setSavedKey] = useState(() => JSON.stringify([fingerprint(document), Boolean(info.available_for_work)]))
  const changeKey = JSON.stringify([fingerprint(document), availableForWork])
  const dirty = changeKey !== savedKey
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!dirty || busy) return
    setBusy(true); setStatus('')
    try { await saveRecord({ type: 'info', document: JSON.parse(document), availableForWork }); setSavedKey(changeKey); saved() }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save.') }
    finally { setBusy(false) }
  }
  return <form id={formId} className={styles.editor} onSubmit={submit}>
    <RichEditor label="Bio" value={document} onChange={setDocument} />
    <div className={styles.checkbox}>
      <Checkbox.Root id={`${formId}-available`} checked={availableForWork} onCheckedChange={value => setAvailableForWork(value === true)} className={styles.checkboxControl}>
        <Checkbox.Indicator className={styles.checkboxIndicator}><Check size={14} aria-hidden="true" /></Checkbox.Indicator>
      </Checkbox.Root>
      <label htmlFor={`${formId}-available`}>Show “{SITE.availabilityLabel}” on the homepage</label>
    </div>
    <SaveAction><button className={styles.primaryButton} form={formId} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save changes'}</button><span role="status">{status}</span></SaveAction>
  </form>
}
