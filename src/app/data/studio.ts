export const STUDIO_LIMITS = { headline: 160, intro: 500, contactLabel: 60, title: 80, text: 300 }

// The web and creative rows keep their links when their titles change.
const services = [
  { id: 'consulting', title: 'AI agent consulting', text: 'Match the model to the task.' },
  { id: 'prompts', title: 'Prompt writing', text: 'Write and test prompts for each model.' },
  { id: 'review', title: 'Code review', text: 'Catch bugs in AI-generated code.' },
  { id: 'web', title: 'Websites & apps', text: 'Build a site, prototype, or custom tool.' },
  { id: 'creative', title: 'Creative coding', text: 'Make games and interactive 3D scenes.' },
] as const

export type StudioCopy = {
  headline: string
  intro: string
  contactLabel: string
  services: { id: typeof services[number]['id']; title: string; text: string }[]
}

export type StudioSettings = { copy: StudioCopy; portraitVersion: string | null; version: number }

export function defaultStudioCopy(author: string): StudioCopy {
  return {
    headline: 'I used to write code.\nNow I write prompts.',
    intro: `I’m ${author}. I know when an AI model needs more context, clearer instructions, or a better example.`,
    contactLabel: 'Let’s talk',
    services: services.map(service => ({ ...service })),
  }
}

/** Compare and store the same trimmed values. Keep deliberate headline and intro breaks. */
export function trimStudioCopy(copy: StudioCopy): StudioCopy {
  return {
    headline: copy.headline.trim(),
    intro: copy.intro.trim(),
    contactLabel: copy.contactLabel.trim(),
    services: copy.services.map(({ id, title, text }) => ({ id, title: title.trim(), text: text.trim() })),
  }
}

export function parseStudioCopy(value: unknown): StudioCopy {
  const fields = value as Partial<StudioCopy> | null
  const rows = fields?.services
  if (!Array.isArray(rows) || rows.length !== services.length) throw new Error('Invalid services.')
  function field(value: unknown, key: keyof typeof STUDIO_LIMITS, label: string) {
    if (typeof value !== 'string' || !value.trim() || value.length > STUDIO_LIMITS[key]) {
      throw new Error(`Invalid ${label}. Use 1–${STUDIO_LIMITS[key]} characters.`)
    }
    if ((key === 'title' || key === 'contactLabel') && /[\r\n]/.test(value)) {
      throw new Error(`Invalid ${label}. Use one line.`)
    }
    return value.replace(/\r\n?/g, '\n')
  }
  return trimStudioCopy({
    headline: field(fields?.headline, 'headline', 'headline'),
    intro: field(fields?.intro, 'intro', 'introduction'),
    contactLabel: field(fields?.contactLabel, 'contactLabel', 'contact button text'),
    services: services.map(({ id }, index) => {
      const row = rows[index]
      if (row?.id !== id) throw new Error('Invalid service.')
      return {
        id,
        title: field(row.title, 'title', `service ${index + 1} title`),
        text: field(row.text, 'text', `service ${index + 1} description`),
      }
    }),
  })
}
