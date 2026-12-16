const author = "Tom Fletcher"
const role = "AI agent prompter and consultant"
const bio = `a former software engineer turned ${role}`

/** Deployment identity and seed defaults; editable Info and SEO are stored in D1. */
export const SITE = {
  name: "rgbjoy",
  author,
  role,
  email: "tom@rgbjoy.com",
  url: "https://rgbjoy.com",
  handle: "@rgbjoy",
  availabilityLabel: "Available for consulting",

  /** Browser tab and search result headline. */
  title: `${author} — ${role}`,

  /** Search results and link previews. */
  description: `${author} is ${bio}. He helps teams choose the right AI model and prompt it effectively.`,

  /** Masthead copy. Split so the invite can end in the contact trigger. */
  intro: {
    lead: `Hi, I'm ${author}, ${bio}. I know how different models work and how to prompt them effectively.`,
    invite: "",
    linkLabel: "Contact me",
  },
} as const

/** Studio page title and description, shared by its metadata and link previews. */
export const STUDIO_SEO = {
  title: `AI agent consulting — ${author}`,
  description: `${author} helps teams tailor prompts to each AI model, test the results, and review the code their agents produce.`,
}

export const ESTIMATE_PATH = "/studio/estimate"
export const ESTIMATE_SEO = {
  title: `Website and app estimate — ${author}`,
  description: "Get a price range and timeline for a website or app, including design, features, and hosting.",
}
