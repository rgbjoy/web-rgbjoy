import type Lenis from 'lenis'

/** Frosted glass plane sits at world Z = 0; the camera sits on +Z looking out through the pane. */
export const GLASS_Z = 0
/** Camera framing gives ~2.20 world units of visible glass height at Z = 0 on a `FRAMING_HEIGHT_PX` window. */
export const CAMERA_Z = 4.5
export const CAMERA_FOV = 27.5
/** Visible vertical span of the glass plane in world units on a `FRAMING_HEIGHT_PX`-tall window. */
export const GLASS_WORLD_HEIGHT =
  2 * (CAMERA_Z - GLASS_Z) * Math.tan((CAMERA_FOV * Math.PI) / 360)
/**
 * Window height in CSS pixels that shows exactly `GLASS_WORLD_HEIGHT` of glass. Every window
 * uses this one scale, so the hand is the same size on a phone, a laptop, or a large monitor:
 * shorter windows show less glass and taller ones more. Set from a ~1300px-tall desktop Chrome window.
 */
export const FRAMING_HEIGHT_PX = 1300
/** World units of glass per CSS pixel, for the 1:1 pixel-to-world lock. */
export const GLASS_UNITS_PER_PX = GLASS_WORLD_HEIGHT / FRAMING_HEIGHT_PX

/** Vertical camera FOV in degrees that shows a window of this height at `GLASS_UNITS_PER_PX`. */
export function cameraFovFor(viewportHeight: number): number {
  const visible = Math.max(viewportHeight, 1) * GLASS_UNITS_PER_PX
  return (2 * Math.atan(visible / 2 / (CAMERA_Z - GLASS_Z)) * 180) / Math.PI
}

/**
 * Live-tunable look and feel parameters for Behind the Glass.
 * Press H on the page to open the lil-gui panel and adjust them live.
 */
export const LOOK = {
  /** Base dark frosted glass colour at the top of the pane (an all-black screen). */
  glassTop: '#0b0b0b',
  /** Base dark frosted glass colour at the bottom of the pane. */
  glassBottom: '#040404',
  /** Shadowed skin tone on the monochrome hand behind the pane. */
  inkDark: '#050505',
  /** Lit highlight tone on the monochrome hand, lit by the screen's own glow. */
  inkLight: '#858585',
  /** Tone the fingertip pad takes where it presses flush against the glass. */
  contactTone: '#a9a9a9',
  /** Multiplies the hand's shading where skin touches the glass (< 1 darkens, > 1 brightens). */
  contactShade: 1.15,
  /** Scales the depth-to-blur mapping across the frosted strata. */
  blurScale: 1.0,
  /** How quickly distance behind the glass washes the hand into the dark haze. */
  haze: 0.72,
  /** Minimum opacity retained by the deepest parts of the hand. */
  deepDensity: 0.46,
  /** Subtle two-octave frost dapple across the glass surface. */
  frost: 0.032,
  /** Micro-refraction jitter of the etched glass surface (in pixels). */
  refraction: 1.15,
  /** How strongly the fingertip pad shifts to `contactTone` where it meets the glass. */
  contactBoost: 0.3,
  /** Subtle 24fps monochrome film grain & dither amplitude. */
  grain: 0.014,
}

export const MOTION = {
  /** Resting distance of the pointer fingertip behind the glass (world units). */
  idleDepth: 0.46,
  /** Peak distance pulled back from the glass while animating down/up for the next stroke. */
  repositionDepth: 0.5,
  /** Vertical half-range of the fingertip's swipe across the glass (world units). */
  strokeHalfRange: 0.46,
  /** How far the hand gently drifts toward the horizontal pointer position while off the glass. */
  pointerFollow: 0.24,
}

/** Shared mutable bridge between the Lenis scroll layer and the R3F render loop. */
export type ScrollBridge = {
  /** Lenis instance driven directly inside R3F's frame loop so DOM scroll and 3D hand stay on the same vsync. */
  lenis: Lenis | null
  /** Cumulative unwrapped CSS pixels scrolled (> 0 = scrolling down list, page moves up). */
  totalScroll: number
  /** Monotonically incremented on every real user scroll event (wheel, touch, key). */
  inputSeq: number
  /** Running total of absolute CSS pixels requested by user scroll events, to tell a flick from a stroke. */
  inputDistance: number
  /** Timestamp (`performance.now()`) of the most recent user scroll input event. */
  lastInputMs: number
  /** Whether the user is actively touching/dragging on a touch screen. */
  isTouching: boolean
  /** Normalized pointer coordinates (-1 left/bottom … +1 right/top), and whether active. */
  pointerX: number
  pointerY: number
  pointerActive: boolean
  /** Incremented for each tapped feed control; the hand reaches over and taps it. */
  tapSeq: number
  /** World position of the latest tap target on the glass plane (z = 0), from the view centre. */
  tapX: number
  tapY: number
  /** Called from the render loop with a tap's `tapSeq` once the fingertip presses it. */
  onTapContact: ((tapSeq: number) => void) | null
}

export function createScrollBridge(): ScrollBridge {
  return {
    lenis: null,
    totalScroll: 0,
    inputSeq: 0,
    inputDistance: 0,
    lastInputMs: -10_000,
    isTouching: false,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    tapSeq: 0,
    tapX: 0,
    tapY: 0,
    onTapContact: null,
  }
}
