'use client'

import { usePathname, useRouter } from 'next/navigation'
import type { SiteMedia } from '../data/media'
import type { StudioSettings } from '../data/studio'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { StoredProject, SiteInfo, SeoSetting } from '../data/content'
import styles from './dashboard.module.css'

import { SaveTarget } from './SaveAction'
import InfoEditor from './InfoEditor'
import StudioEditor from './StudioEditor'
import { ProjectList, SeoEditor } from './Editors'
import ThoughtsEditor from './ThoughtsEditor'
import { sectionFor } from './sections'

type Data = { media: SiteMedia[]; projects: StoredProject[]; info: SiteInfo; studio: StudioSettings; seo: SeoSetting[] }
export default function Dashboard({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [saveTarget, setSaveTarget] = useState<HTMLDivElement | null>(null)
  const section = sectionFor(usePathname())
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [needsLogin, setNeedsLogin] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [savedSection, setSavedSection] = useState<typeof section>()
  const [draftPending, setDraftPending] = useState(false)
  const saved = () => { setSavedSection(section); setRefresh(value => value + 1); router.refresh() }
  useEffect(() => {
    const controller = new AbortController()
    fetch('/dashboard/api', { signal: controller.signal }).then(async response => {
      if (response.status === 401) { setData(null); setNeedsLogin(true); return }
      if (!response.ok) throw new Error('Could not load settings.')
      setNeedsLogin(false)
      setData(await response.json())
    }).catch(error => { if (error.name !== 'AbortError') setError(error.message) })
    return () => controller.abort()
  }, [refresh])
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    setSigningIn(true)
    setError('')
    try {
      const response = await fetch('/dashboard/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      if (!response.ok) throw new Error(((await response.json()) as { error?: string }).error || 'Could not sign in.')
      form.reset()
      setNeedsLogin(false)
      setRefresh(value => value + 1)
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not sign in.') }
    finally { setSigningIn(false) }
  }
  async function logout() {
    if (draftPending && !window.confirm('Sign out and lose unsaved changes to your thought?')) return
    try {
      const response = await fetch('/dashboard/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Could not sign out.')
      setData(null)
      setDraftPending(false)
      setSavedSection(undefined)
      setNeedsLogin(true)
      setError('')
    } catch { setError('Could not sign out. Please try again.') }
  }
  return <SaveTarget.Provider value={saveTarget}><main className={styles.dashboard}>
    <nav className={styles.accountLinks} aria-label="Account links">
      {/* Full navigation fetches current public layout data after editing. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/">View site ↗</a>
      {data && <button onClick={logout}>Sign out</button>}
    </nav>
    <h1>Dashboard</h1>
    {error && <p role="alert">{error}</p>}
    {needsLogin && <form onSubmit={login} className={styles.editor}>
      <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={256} autoFocus /></label>
      <button disabled={signingIn}>{signingIn ? 'Signing in…' : 'Sign in'}</button>
    </form>}
    {!data && !error && !needsLogin && <p>Loading…</p>}
    {data && <>
      {children}
      {section && section === savedSection && <p role="status">Saved. Your changes are live.</p>}
      <div hidden={section !== 'Info'}><SaveTarget.Provider value={section === 'Info' ? saveTarget : null}><InfoEditor key={JSON.stringify(data.info)} info={data.info} saved={saved} /></SaveTarget.Provider></div>
      <div hidden={section !== 'Studio'}><SaveTarget.Provider value={section === 'Studio' ? saveTarget : null}>
        <StudioEditor key={data.studio.version} studio={data.studio} saved={saved} />
      </SaveTarget.Provider></div>
      <div hidden={section !== 'Projects'}><SaveTarget.Provider value={section === 'Projects' ? saveTarget : null}><ProjectList key={JSON.stringify(data.projects)} projects={data.projects} saved={saved} /></SaveTarget.Provider></div>
      <div hidden={section !== 'Thoughts'}><SaveTarget.Provider value={section === 'Thoughts' ? saveTarget : null}>
        <ThoughtsEditor active={section === 'Thoughts'} onPendingChange={setDraftPending} />
      </SaveTarget.Provider></div>
      <div hidden={section !== 'SEO'}><SaveTarget.Provider value={section === 'SEO' ? saveTarget : null}><SeoEditor key={JSON.stringify([data.seo, data.media])} seo={data.seo[0]} media={data.media} saved={saved} /></SaveTarget.Provider></div>
    </>}
    <div className={styles.saveBar}><div ref={setSaveTarget} className={styles.saveBarInner} /></div>
  </main></SaveTarget.Provider>
}
