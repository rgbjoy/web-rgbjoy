import { ESTIMATE_PATH, SITE } from "../data/site"
import { portraitUrl } from "../data/media"
import type { StudioSettings } from "../data/studio"
import { CARE_PLANS, formatPrice, formatRange, formatWeeks, SITE_TYPES } from "./pricing"

/** Keep the assistant guides in sync with the studio and the separate estimator. */
export function studioMarkdown(author: string, { copy, portraitVersion }: StudioSettings) {
  return [
    "## Studio",
    "",
    copy.headline,
    "",
    copy.intro,
    "",
    `[${copy.contactLabel}](${SITE.url}/studio) · [Portrait](${SITE.url}${portraitUrl(portraitVersion)})`,
    "",
    ...copy.services.flatMap(service => [`### ${service.title}`, "", service.text, ""]),
    "### Website and app starting prices",
    "",
    `Use the [website estimator](${SITE.url}${ESTIMATE_PATH}) for a range in USD. ${author} confirms a fixed price after a free call. Consulting is priced separately.`,
    "",
    ...SITE_TYPES.map(type => `- ${type.label} · ${formatRange(type.price)}, ${formatWeeks(type.weeks)}`),
    "",
    "### Hosting and care, monthly",
    "",
    ...CARE_PLANS.map(plan => `- ${plan.label} · ${plan.monthly ? `${formatPrice(plan.monthly)}/mo` : "no monthly fee"}. ${plan.description}`),
    "",
  ].join("\n")
}
