export const PROJECT_PLATFORMS = ['web', 'macos', 'ios'] as const
export type ProjectPlatform = (typeof PROJECT_PLATFORMS)[number]

export const PROJECT_PLATFORM_LABELS: Record<ProjectPlatform, string> = {
  web: 'Web app',
  macos: 'macOS app',
  ios: 'iOS app',
}

export const PROJECT_PLATFORM_SHORT_LABELS: Record<ProjectPlatform, string> = {
  web: 'Web',
  macos: 'macOS',
  ios: 'iOS',
}

const platformOrder = new Map<string, number>(
  PROJECT_PLATFORMS.map((platform, index) => [platform, index]),
)

export function isProjectPlatform(value: unknown): value is ProjectPlatform {
  return typeof value === 'string' && platformOrder.has(value)
}

/** Deduplicates and sorts platforms in canonical order (web, macos, ios). */
export function normalizeProjectPlatforms(values: readonly ProjectPlatform[]): ProjectPlatform[] {
  return [...new Set(values)].sort(
    (a, b) => (platformOrder.get(a) ?? 0) - (platformOrder.get(b) ?? 0),
  )
}

/** Parses stored JSON platforms safely, dropping any unrecognized entries. */
export function parseProjectPlatforms(raw: string | null | undefined): ProjectPlatform[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return normalizeProjectPlatforms(parsed.filter(isProjectPlatform))
  } catch {
    return []
  }
}
