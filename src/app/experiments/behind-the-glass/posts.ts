export type FeedPost = {
  username: string
  verified: boolean
  /** Accounts you already follow show no Follow button, like the real feed. */
  following: boolean
  /** Second header line: a place, or "Suggested for you". */
  subtitle?: string
  /** Short relative time shown after the username. */
  ago: string
  caption: string
  /** The account named in "Liked by … and N others". */
  likedBy: string
  likes: number
  comments: number
  reposts: number
  shares: number
  /** Photo aspect ratio as CSS `width / height`. */
  aspect: '3 / 4' | '4 / 5' | '1 / 1'
  /** Carousel posts show page dots under the photo. */
  slides?: number
  /** Placeholder photo shading: gradient angle and two white alphas, kept faint so the hand reads through. */
  tone: { angle: number; from: number; to: number }
}

/** Fictional accounts; the feed loops endlessly. */
export const POSTS: FeedPost[] = [
  {
    username: 'lowtide.archive',
    verified: true,
    following: true,
    ago: '12h',
    caption:
      'TBT. For so long the inlet was THE wave on this stretch of coast. Glassy all morning, nobody out, and the north side throwing off the jetty like it owed us something.',
    likedBy: 'saltandsilver',
    likes: 311,
    comments: 22,
    reposts: 4,
    shares: 11,
    aspect: '4 / 5',
    tone: { angle: 168, from: 0.085, to: 0.03 },
  },
  {
    username: 'slowshutter',
    verified: false,
    following: false,
    subtitle: 'Suggested for you',
    ago: '2w',
    caption: 'Thirty seconds of nothing moving except the water.',
    likedBy: 'grainyday',
    likes: 9308,
    comments: 90,
    reposts: 45,
    shares: 3573,
    aspect: '3 / 4',
    tone: { angle: 190, from: 0.04, to: 0.075 },
  },
  {
    username: 'pier.and.grain',
    verified: false,
    following: false,
    subtitle: 'Brevard County, FL',
    ago: '2w',
    caption: 'First light under the pier. The pilings hum when the swell is up.',
    likedBy: 'tidepool.tom',
    likes: 1077,
    comments: 25,
    reposts: 9,
    shares: 154,
    aspect: '3 / 4',
    slides: 4,
    tone: { angle: 175, from: 0.075, to: 0.035 },
  },
  {
    username: 'quietrooms',
    verified: false,
    following: true,
    ago: '5h',
    caption: 'Someone keeps leaving fingerprints on the window.',
    likedBy: 'nofilter.nora',
    likes: 312,
    comments: 22,
    reposts: 2,
    shares: 6,
    aspect: '1 / 1',
    tone: { angle: 140, from: 0.06, to: 0.025 },
  },
  {
    username: 'halftone.hours',
    verified: true,
    following: false,
    subtitle: 'Suggested for you',
    ago: '1d',
    caption: 'Grain over sharpness, always.',
    likedBy: 'kelp.forest',
    likes: 48211,
    comments: 403,
    reposts: 212,
    shares: 1830,
    aspect: '4 / 5',
    slides: 3,
    tone: { angle: 205, from: 0.03, to: 0.07 },
  },
  {
    username: 'nightwalks.bw',
    verified: false,
    following: true,
    subtitle: 'Jupiter, FL',
    ago: '4d',
    caption:
      'Every lit screen on the block at 2am. You can tell who is still awake by the blue on the ceilings, and who is pressed right up against the glass.',
    likedBy: 'grainyday',
    likes: 6540,
    comments: 128,
    reposts: 31,
    shares: 402,
    aspect: '3 / 4',
    tone: { angle: 120, from: 0.025, to: 0.065 },
  },
  {
    username: 'studio.ash',
    verified: true,
    following: true,
    ago: '6d',
    caption: 'Black on black on black. New series up Friday.',
    likedBy: 'saltandsilver',
    likes: 182044,
    comments: 1902,
    reposts: 960,
    shares: 12400,
    aspect: '4 / 5',
    slides: 5,
    tone: { angle: 160, from: 0.05, to: 0.02 },
  },
  {
    username: 'ink.and.ice',
    verified: false,
    following: false,
    subtitle: 'Montauk, NY',
    ago: '8h',
    caption: 'Frost on the pane again. Took this one from the inside.',
    likedBy: 'tidepool.tom',
    likes: 732,
    comments: 18,
    reposts: 3,
    shares: 27,
    aspect: '1 / 1',
    tone: { angle: 215, from: 0.07, to: 0.03 },
  },
  {
    username: 'greyscale.daily',
    verified: false,
    following: true,
    ago: '1w',
    caption: 'Day 214. Shapes and shadows.',
    likedBy: 'nofilter.nora',
    likes: 15890,
    comments: 236,
    reposts: 58,
    shares: 914,
    aspect: '3 / 4',
    tone: { angle: 150, from: 0.035, to: 0.08 },
  },
  {
    username: 'frontpane',
    verified: true,
    following: false,
    subtitle: 'Suggested for you',
    ago: '2d',
    caption: 'Keep scrolling. We can see you too.',
    likedBy: 'kelp.forest',
    likes: 77301,
    comments: 5120,
    reposts: 2210,
    shares: 9050,
    aspect: '4 / 5',
    tone: { angle: 185, from: 0.065, to: 0.03 },
  },
]
