"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { ESTIMATE_PATH } from "../data/site"
import { portraitUrl } from "../data/media"
import type { StudioSettings } from "../data/studio"
import { useInfo, usePortfolio } from "../utilities/PortfolioProvider"
import { useSiteShell } from "../utilities/SiteShell"
import styles from "./page.module.css"

export function Studio({ copy, portraitVersion }: Pick<StudioSettings, "copy" | "portraitVersion">) {
  const router = useRouter()
  const { author } = useInfo()
  const { openContact } = useSiteShell()
  const example = usePortfolio().experiments.find(item => item.href === "/experiments/gradient-flow")

  // Existing bookmarks link to the calculator's former section on this page.
  useEffect(() => {
    function followEstimateLink() {
      if (window.location.hash === "#estimate") router.replace(ESTIMATE_PATH)
    }
    followEstimateLink()
    window.addEventListener("hashchange", followEstimateLink)
    return () => window.removeEventListener("hashchange", followEstimateLink)
  }, [router])

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <h1 className={styles.title}>{copy.headline}</h1>
        <p className={styles.lead}>{copy.intro}</p>
        <button type="button" className={styles.contact} onClick={openContact}>{copy.contactLabel}</button>
        <Image className={styles.portrait} src={portraitUrl(portraitVersion)} unoptimized={Boolean(portraitVersion)} alt={author}
          width={452} height={365} sizes="(max-width: 680px) 30vw, 280px" />
      </header>

      <section aria-labelledby="consulting">
        <h2 id="consulting" className={styles.heading}>What I do</h2>
        <ul className={styles.services}>
          {copy.services.map(service => (
            <li key={service.id} className={styles.service}>
              <h3>{service.title}</h3>
              <p>{service.text}</p>
              {service.id === "web" && (
                <Link id="estimate" href={ESTIMATE_PATH} prefetch={false}>Get a website estimate</Link>
              )}
              {service.id === "creative" && example && (
                <Link href={example.href} prefetch={false}>See {example.title}</Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
