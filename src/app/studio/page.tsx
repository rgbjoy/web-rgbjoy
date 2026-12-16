import type { Metadata } from "next"

import { STUDIO_SEO } from "../data/site"
import { getSettings } from "../server/content"
import { Studio } from "./Studio"

export const metadata: Metadata = {
  ...STUDIO_SEO,
  alternates: { canonical: "/studio" },
}

/** Linked from the menu, the homepage intro and the availability pill; listed in the sitemap and llms.txt. */
export default async function StudioPage() {
  const { studio } = await getSettings()
  return <Studio copy={studio.copy} portraitVersion={studio.portraitVersion} />
}
