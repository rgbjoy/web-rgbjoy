import { useId } from 'react'

/*
 * Feed UI elements traced 1:1 from the dark card in Vecteezy's "New Instagram feed
 * interface design update in dark and light" (vecteezy.com, #65740357), plus a repost icon
 * drawn to match. Paths keep the artwork's own units; every icon except the avatar renders
 * at the same scale so their relative sizes match the source. Colours are reduced to black
 * and white for this experiment.
 */

/** Rendered CSS pixels per source artwork unit; ~22px action icons with ~2px strokes. */
const SCALE = 0.26
/** Source stroke weight for comment, send, repost, and outlined heart and bookmark. */
const STROKE = 7.5

type IconProps = { className?: string }

function size(width: number, height: number) {
  return {
    width: Math.round(width * SCALE * 10) / 10,
    height: Math.round(height * SCALE * 10) / 10,
    viewBox: `0 0 ${width} ${height}`,
  }
}

const RING =
  'M51.23 0C79.53 0 102.47 22.94 102.47 51.23C102.47 79.53 79.53 102.47 51.23 102.47C22.94 102.47 0 79.53 0 51.23C0 22.94 22.94 0 51.23 0Z'
const FACE =
  'M51.23 6.54C75.92 6.54 95.93 26.55 95.93 51.23C95.93 75.92 75.92 95.93 51.23 95.93C26.55 95.93 6.54 75.92 6.54 51.23C6.54 26.55 26.55 6.54 51.23 6.54Z'
const SHOULDERS =
  'M51.23 63.15C69.34 63.15 84.01 77.83 84.01 95.93C84.01 114.03 69.34 128.71 51.23 128.71C33.13 128.71 18.45 114.03 18.45 95.93C18.45 77.83 33.13 63.15 51.23 63.15Z'
const HEAD =
  'M51.23 21.65C61.13 21.65 69.15 29.67 69.15 39.57C69.15 49.46 61.13 57.48 51.23 57.48C41.34 57.48 33.32 49.46 33.32 39.57C33.32 29.67 41.34 21.65 51.23 21.65Z'

/** Story-ring avatar with the placeholder silhouette, ring graded white to grey. */
export function AvatarIcon({ className, px = 32 }: IconProps & { px?: number }) {
  const id = useId()
  const ring = `${id}-ring`
  const clip = `${id}-clip`
  return (
    <svg
      className={className}
      width={px}
      height={px}
      viewBox="0 0 102.47 102.47"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ring} x1="0.1" y1="0.9" x2="0.9" y2="0.1">
          <stop offset="0" stopColor="#5c5c5c" />
          <stop offset="0.55" stopColor="#bdbdbd" />
          <stop offset="1" stopColor="#f4f4f4" />
        </linearGradient>
        <clipPath id={clip}>
          <path d={FACE} />
        </clipPath>
      </defs>
      <path d={RING} fill={`url(#${ring})`} />
      <path d={FACE} fill="#161616" />
      <g clipPath={`url(#${clip})`} fill="#4a4a4a">
        <path d={SHOULDERS} />
        <path d={HEAD} />
      </g>
    </svg>
  )
}

const BADGE =
  'M20.99 5.86C21.66 4.71 22.88 4 24.21 4C25.53 4 26.76 4.71 27.42 5.86L27.42 5.86C27.73 6.39 28.24 6.78 28.83 6.94C29.43 7.1 30.06 7.02 30.6 6.71C30.6 6.71 30.6 6.71 30.6 6.71C31.75 6.05 33.16 6.05 34.31 6.71C35.46 7.37 36.17 8.6 36.17 9.92C36.17 9.92 36.17 9.93 36.17 9.93C36.17 10.54 36.41 11.13 36.85 11.57C37.28 12.01 37.88 12.25 38.49 12.25C38.49 12.25 38.49 12.25 38.5 12.25C39.82 12.25 41.04 12.96 41.71 14.11C42.37 15.26 42.37 16.67 41.71 17.82C41.71 17.82 41.71 17.82 41.71 17.82C41.4 18.35 41.31 18.99 41.48 19.58C41.63 20.18 42.02 20.69 42.56 21C42.56 21 42.56 21 42.56 21C43.71 21.66 44.42 22.89 44.42 24.21C44.42 25.54 43.71 26.76 42.56 27.43L42.56 27.43C42.02 27.74 41.63 28.24 41.48 28.84C41.31 29.44 41.4 30.07 41.71 30.61L41.71 30.61C42.37 31.76 42.37 33.17 41.71 34.32C41.04 35.47 39.82 36.17 38.5 36.17C38.49 36.17 38.49 36.17 38.49 36.17C37.88 36.17 37.28 36.42 36.85 36.85C36.41 37.29 36.17 37.88 36.17 38.5C36.17 38.5 36.17 38.5 36.17 38.5C36.17 39.83 35.46 41.05 34.31 41.71C33.16 42.38 31.75 42.38 30.6 41.71L30.6 41.71C30.06 41.4 29.43 41.32 28.83 41.48C28.24 41.64 27.73 42.03 27.42 42.57L27.42 42.57C26.76 43.71 25.53 44.42 24.21 44.42C22.88 44.42 21.66 43.71 20.99 42.57L20.99 42.57C20.68 42.03 20.18 41.64 19.58 41.48C18.98 41.32 18.35 41.4 17.81 41.71L17.81 41.71C16.66 42.38 15.25 42.38 14.1 41.71C12.95 41.05 12.25 39.83 12.25 38.5C12.25 38.5 12.25 38.5 12.25 38.5C12.25 37.88 12 37.29 11.56 36.85C11.13 36.42 10.54 36.17 9.92 36.17L9.92 36.17C8.59 36.17 7.37 35.47 6.7 34.32C6.04 33.17 6.04 31.76 6.7 30.61L6.7 30.61C7.01 30.07 7.1 29.44 6.94 28.84C6.78 28.24 6.39 27.74 5.85 27.43L5.85 27.43C4.7 26.76 4 25.54 4 24.21C4 22.89 4.7 21.66 5.85 21C5.85 21 5.85 21 5.85 21C6.39 20.69 6.78 20.18 6.94 19.58C7.1 18.99 7.01 18.35 6.7 17.82C6.7 17.82 6.7 17.82 6.7 17.82C6.04 16.67 6.04 15.26 6.7 14.11C7.37 12.96 8.59 12.25 9.92 12.25L9.92 12.25C10.54 12.25 11.13 12.01 11.56 11.57C12 11.13 12.25 10.54 12.25 9.93C12.25 9.93 12.25 9.92 12.25 9.92C12.25 8.6 12.95 7.37 14.1 6.71C15.25 6.05 16.66 6.05 17.81 6.71C17.81 6.71 17.81 6.71 17.81 6.71C18.35 7.02 18.98 7.1 19.58 6.94C20.18 6.78 20.68 6.39 20.99 5.86L20.99 5.86Z'

export function VerifiedIcon({ className }: IconProps) {
  return (
    <svg className={className} {...size(48.42, 48.42)} aria-hidden="true">
      <path d={BADGE} fill="#f2f2f2" />
      <path
        d="M19.67 23.87L23.37 27.76L30.33 18.19"
        fill="none"
        stroke="#000"
        strokeWidth={6.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function MoreIcon({ className }: IconProps) {
  return (
    <svg className={className} {...size(73, 14.42)} aria-hidden="true" fill="currentColor">
      <circle cx={7.21} cy={7.21} r={7.21} />
      <circle cx={36.5} cy={7.21} r={7.21} />
      <circle cx={65.79} cy={7.21} r={7.21} />
    </svg>
  )
}

type ToggleIconProps = IconProps & { filled: boolean }

const HEART =
  'M56.1 17.99C64.63 4 81.71 4 90.25 11.11C98.78 18.22 108.19 44.55 56.1 75.13C4 44.55 13.41 18.22 21.95 11.11C30.49 4 47.56 4 56.1 17.99Z'

/** The source heart is a solid red fill; here it is outlined until liked, then solid white. */
export function HeartIcon({ className, filled }: ToggleIconProps) {
  return (
    <svg className={className} {...size(112.19, 79.13)} aria-hidden="true">
      <path
        d={HEART}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function CommentIcon({ className }: IconProps) {
  return (
    <svg className={className} {...size(84.57, 80.25)} aria-hidden="true">
      <path
        d="M4 39.71C4 59.42 20.7 75.43 41.27 75.43C46.43 75.43 56.25 73.04 60.97 71.05L80.57 76.25L73.53 59.05C73.53 59.05 78.55 46.28 78.55 39.71C78.55 20 61.84 4 41.27 4C20.7 4 4 20 4 39.71Z"
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SendIcon({ className }: IconProps) {
  return (
    <svg className={className} {...size(89.68, 76.47)} aria-hidden="true">
      <path
        d="M4 4L34.67 30.22L41.95 72.47L85.68 4L4 4ZM34.67 30.22L85.68 4"
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Two arrows chasing round a rounded loop, in the same units and stroke as the traced set. */
export function RepostIcon({ className }: IconProps) {
  return (
    <svg className={className} {...size(72.8, 80)} aria-hidden="true">
      <path
        d="M54.4 4L68.8 18.4L54.4 32.8M4 36.4V32.8A14.4 14.4 0 0 1 18.4 18.4H68.8M18.4 76L4 61.6L18.4 47.2M68.8 43.6V47.2A14.4 14.4 0 0 1 54.4 61.6H4"
        fill="none"
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const BOOKMARK =
  'M4 84.81L4 19.33C4 10.86 9.03 4 15.24 4L65.76 4C71.97 4 77 10.86 77 19.33L77 84.81C77 87.43 75.42 89.8 72.99 90.8C70.56 91.81 67.77 91.25 65.91 89.39C65.91 89.39 50.13 71.09 43.44 63.34C42.7 62.48 41.63 61.99 40.5 61.99C39.37 61.99 38.3 62.48 37.56 63.34C30.87 71.09 15.09 89.39 15.09 89.39C13.23 91.25 10.44 91.81 8.01 90.8C5.58 89.8 4 87.43 4 84.81Z'

/** The source bookmark is solid; here it is outlined until saved, then solid white. */
export function BookmarkIcon({ className, filled }: ToggleIconProps) {
  return (
    <svg className={className} {...size(81, 95.81)} aria-hidden="true">
      <path
        d={BOOKMARK}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
    </svg>
  )
}
