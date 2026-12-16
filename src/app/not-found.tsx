import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { SITE } from "./data/site"
import { SiteShell } from "./utilities/SiteShell"
import { SmileIcon } from "./utilities/SmileIcon"
import pageStyles from "./page.module.css"
import styles from "./not-found.module.css"

export const metadata = {
  title: `404 · Page not found — ${SITE.name}`,
}

export default function NotFound() {
  return (
    <SiteShell fallback>
      <main className={styles.page}>
        <h1 aria-label="404 — Page not found">
          <span className={styles.code} aria-hidden="true">
            4<SmileIcon />4
          </span>
          Page not found
        </h1>
        <Link href="/" className={`${pageStyles.pill} ${styles.home}`}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back home
        </Link>
      </main>
    </SiteShell>
  )
}
