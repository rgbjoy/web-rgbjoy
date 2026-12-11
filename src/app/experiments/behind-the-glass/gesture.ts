import { GLASS_UNITS_PER_PX } from './tuning'

export type GesturePhase =
  | 'idle'
  | 'approach'
  | 'touching'
  | 'reposition'
  | 'lift'
  | 'tap'
  | 'flick'

export type GestureInput = {
  /** Signed CSS pixels scrolled since the previous frame (> 0 = scrolling down list, page moves UP). */
  scrollDelta: number
  /** Current signed scroll velocity in CSS px/s. */
  scrollVelocity: number
  /** Monotonic counter incremented only when a real user scroll event (wheel, touch, key) occurs. */
  inputSeq: number
  /** Running total of absolute CSS pixels requested by user scroll input, to size a flick. */
  inputDistance?: number
  /** True when user scroll input (wheel, touch, or key) occurred recently. */
  activeInput: boolean
  /** True while a touch gesture is physically held down. */
  isTouching: boolean
  /** Normalized pointer coordinates in [-1, 1] (+X right, +Y up). */
  pointerX: number
  pointerY?: number
  /** Whether a pointer is currently inside the viewport. */
  pointerActive: boolean
  /** Respect reduced motion preference. */
  reducedMotion: boolean
  /** Incremented for each tapped control; a higher value than last frame starts a tap. */
  tapSeq?: number
  /** Tap target on the glass plane, in world units from the fingertip's resting column (+X right). */
  tapX?: number
  /** Tap target height on the glass plane in world units (+Y up). */
  tapY?: number
}

export type GestureConfig = {
  idleDepth: number
  repositionDepth: number
  strokeHalfRange: number
  /** World units the fingertip follows the pointer per unit of `strokeX` (only sizes tap travel). */
  pointerFollow?: number
}

export type HandGestureState = {
  phase: GesturePhase
  /** Exact vertical fingertip position on the glass plane in world units (+Y is up). */
  fingerY: number
  /** Normalized horizontal hand offset in [-1, 1] (+1 is right); frozen while touching so X never slips. */
  strokeX: number
  /** Extra horizontal fingertip offset in world units while reaching for a tapped control (0 at rest). */
  reachX: number
  /** Subtle vertical pointer lean [-1, 1] active only while off the glass (for gentle wrist tilt). */
  pointerLeanY: number
  /** Distance of the index fingertip pad behind the frosted glass (>= 0; 0 = touching). */
  depth: number
  /** Contact pressure against the glass (0 = lifted, 1 = firmly pressed). */
  press: number
  /** Smoothed signed push direction (+1 pulling up when scrolling down, -1 pulling down). */
  dragDir: number
  /** How extended/engaged the pointer finger is (0.55 relaxed idle … 1.0 active scroll). */
  pointAmount: number
  /** Current return-arc lift bell [0, 1] during `reposition` (for wrist/finger secondary motion). */
  repositionArc: number
  /** Direction of the active stroke (+1 pulling up when scrolling down, -1 pulling down). */
  pushDir: 1 | -1
  /** Continuous idle clock in seconds for subtle breathing sway. */
  clock: number
  /** `tapSeq` of the latest tap that reached the glass (or was cut short), so the UI can react on contact. */
  tapContactSeq: number
  /** Internal state for return arcs, quiet lift timing, and stale-input gating. */
  _quietSeconds: number
  _repoProgress: number
  _repoDuration: number
  _repoFromY: number
  _repoToY: number
  _repoStartDepth: number
  _repoSide: number
  /** `inputSeq` captured when entering `lift` or `reposition`, preventing old events from re-triggering contact. */
  _gatedInputSeq: number
  _tapSeq: number
  _tapTime: number
  _tapReach: number
  _tapFromX: number
  _tapFromStrokeX: number
  _tapToX: number
  _tapFromY: number
  _tapToY: number
  _tapStartDepth: number
  _tapArc: number
  /** Seconds since the last user scroll event (a new `inputSeq`). */
  _inputQuietSeconds: number
  _lastInputSeq: number
  /** `inputDistance` as of the previous frame. */
  _prevInputDistance: number
  _flickTime: number
  _flickContact: number
  _flickStartDepth: number
  _flickInputBase: number
  _flickReleased: boolean
  _flickVelocity: number
}

const DEFAULT_CONFIG: GestureConfig = {
  idleDepth: 0.46,
  repositionDepth: 0.5,
  strokeHalfRange: 0.46,
  pointerFollow: 0.24,
}

/** Quiet time after scroll content stops moving before lifting straight away from the glass. */
const RELEASE_QUIET_SECONDS = 0.14
/** Velocity floor (px/s) below which scroll content counts as stopped while already touching. */
const STOP_SPEED_PX = 20
/** Minimum speed (px/s) needed from a fresh user input to re-engage the glass from `idle`/`lift`. */
const ENGAGE_SPEED_PX = 70
/** Minimum speed (px/s) to commit to curving back onto the glass after a reposition arc. */
const REPO_CONTINUE_SPEED_PX = 85
/** Minimum frame delta (px) to treat the page as actively moving. */
const MOVE_DELTA_PX = 0.15
/** Resting idle height behind the frost (lower-middle, poised to touch and pull up cleanly). */
const IDLE_Y_FRACTION = -0.34
/** Fresh landing position at the start of a return stroke (fraction of strokeHalfRange). */
const STROKE_START_FRACTION = 0.84
/** Fraction of strokeHalfRange past which a new scroll repositions to the start before touching. */
const REPO_START_THRESHOLD = 0.25
/** Distance the fingertip hovers in front of a tapped control before pressing into the glass. */
const TAP_HOVER_DEPTH = 0.09
/** Time to press from the hover point onto the glass, accelerating like a real tap. */
const TAP_PRESS_SECONDS = 0.075
/** Time the pad stays pressed flat on the glass before lifting back to rest. */
const TAP_HOLD_SECONDS = 0.08
/** A flick strikes the glass from rest this fast, riding the content as it lands. */
const FLICK_LAND_SECONDS = 0.06
/** Time a flick stays on the glass, speeding up past the content, before letting go. */
const FLICK_CONTACT_SECONDS = 0.05
/** Input counts as still arriving if the last scroll event was this recent. */
const FLICK_QUIET_SECONDS = 0.05
/** Scroll input beyond this (more than about one wheel notch or arrow key) is a full stroke. */
const FLICK_MAX_PX = 150
/** How hard the finger speeds up through a flick (world units per second squared). */
const FLICK_ACCEL = 40
/** Top fingertip speed in a flick (world units per second), well past a notch's scroll speed. */
const FLICK_PEAK_SPEED = 2.6
/** The finger keeps speeding up for this long after leaving the glass, then coasts. */
const FLICK_PUSH_SECONDS = 0.04
/** How quickly the fingertip slows once it is coasting off the glass. */
const FLICK_FOLLOW_DECAY = 9
/** Time from letting go until the hand settles back toward rest. */
const FLICK_RELEASE_SECONDS = 0.3

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const smoothDamp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt))
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const lerp = (from: number, to: number, t: number) => from + (to - from) * t

/**
 * Wraps a delta between two positions on a periodic scroll track of length `limit`
 * so crossing Lenis's infinite seam never looks like a backwards jump.
 */
export function wrappedScrollDelta(current: number, previous: number, limit: number): number {
  let delta = current - previous
  if (limit > 0) {
    if (delta > limit * 0.5) delta -= limit
    else if (delta < -limit * 0.5) delta += limit
  }
  return delta
}

/**
 * Converts a client point to world units on the frosted glass plane (`z = 0`), measured from the
 * centre of `bounds` (the box the canvas fills). The camera shows the glass at `GLASS_UNITS_PER_PX`,
 * the same scale on both axes.
 */
export function clientToGlassWorld(
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  return {
    x: (clientX - bounds.left - bounds.width / 2) * GLASS_UNITS_PER_PX,
    y: (bounds.top + bounds.height / 2 - clientY) * GLASS_UNITS_PER_PX,
  }
}

/**
 * Converts a CSS pixel scroll delta into the exact vertical world-unit displacement
 * on the frosted glass plane (`z = 0`) so the fingertip stays 1:1 welded to the content.
 */
export function pixelsToGlassWorldY(deltaPx: number): number {
  return deltaPx * GLASS_UNITS_PER_PX
}

export function createGestureState(config: GestureConfig = DEFAULT_CONFIG): HandGestureState {
  const idleY = config.strokeHalfRange * IDLE_Y_FRACTION
  return {
    phase: 'idle',
    fingerY: idleY,
    strokeX: 0,
    reachX: 0,
    pointerLeanY: 0,
    depth: config.idleDepth,
    press: 0,
    dragDir: 0,
    pointAmount: 0.55,
    repositionArc: 0,
    pushDir: 1,
    clock: 0,
    tapContactSeq: 0,
    _quietSeconds: 0,
    _repoProgress: 0,
    _repoDuration: 0.26,
    _repoFromY: idleY,
    _repoToY: -config.strokeHalfRange * STROKE_START_FRACTION,
    _repoStartDepth: config.idleDepth,
    _repoSide: 1,
    _gatedInputSeq: 0,
    _tapSeq: 0,
    _tapTime: 0,
    _tapReach: 0.3,
    _tapFromX: 0,
    _tapFromStrokeX: 0,
    _tapToX: 0,
    _tapFromY: idleY,
    _tapToY: idleY,
    _tapStartDepth: config.idleDepth,
    _tapArc: 0,
    _inputQuietSeconds: 0,
    _lastInputSeq: 0,
    _prevInputDistance: 0,
    _flickTime: 0,
    _flickContact: 0,
    _flickStartDepth: config.idleDepth,
    _flickInputBase: 0,
    _flickReleased: false,
    _flickVelocity: 0,
  }
}

function beginLift(state: HandGestureState, inputSeq: number) {
  state.phase = 'lift'
  state._gatedInputSeq = inputSeq
}

function beginReposition(
  state: HandGestureState,
  pushDir: 1 | -1,
  speedPx: number,
  inputSeq: number,
  config: GestureConfig,
) {
  // Subtle organic stroke-to-stroke variation so continuous scrolling feels human rather than mechanical.
  const jitter = Math.sin(state.clock * 2.17 + state.fingerY * 5.3)
  const landingFraction = STROKE_START_FRACTION + jitter * 0.055
  const targetStartY = -pushDir * config.strokeHalfRange * landingFraction
  const travel = Math.abs(targetStartY - state.fingerY)

  state.phase = 'reposition'
  state.pushDir = pushDir
  state._repoProgress = 0
  state._repoFromY = state.fingerY
  state._repoToY = targetStartY
  state._repoStartDepth = state.depth
  state._gatedInputSeq = inputSeq
  const travelFactor = clamp(travel / Math.max(config.strokeHalfRange * 1.7, 0.2), 0.35, 1)
  const speedFactor = clamp((speedPx - 250) / 1400, 0, 1)
  const cadenceJitter = 1 + Math.cos(state.clock * 1.73) * 0.08
  state._repoDuration = (0.16 + 0.14 * travelFactor - 0.05 * speedFactor) * cadenceJitter
  state._repoSide = (pushDir > 0 ? 1 : -1) * (1 + jitter * 0.22)
  state._quietSeconds = 0
}

/**
 * Starts reaching for a tapped control from wherever the hand is. A tap still on its way
 * counts as landed so the UI never waits on a tap the hand abandoned.
 */
function beginTap(
  state: HandGestureState,
  tapSeq: number,
  toX: number,
  toY: number,
  inputSeq: number,
  config: GestureConfig,
) {
  state.tapContactSeq = state._tapSeq
  const pointerFollow = config.pointerFollow ?? DEFAULT_CONFIG.pointerFollow ?? 0
  const fromX = state.reachX + state.strokeX * pointerFollow
  const travel = Math.hypot(toX - fromX, toY - state.fingerY)

  state.phase = 'tap'
  state._tapSeq = tapSeq
  state._tapTime = 0
  state._tapReach = clamp(0.2 + travel * 0.2, 0.22, 0.5)
  state._tapFromX = state.reachX
  state._tapFromStrokeX = state.strokeX
  state._tapToX = toX
  state._tapFromY = state.fingerY
  state._tapToY = toY
  state._tapStartDepth = state.depth
  // Pull away from the glass mid-reach when starting close to it, so the pad never slides across it.
  state._tapArc = 0.03 + 0.14 * clamp(1 - state.depth / 0.3, 0, 1) * clamp(travel / 0.3, 0, 1)
  state._gatedInputSeq = inputSeq
  state._quietSeconds = 0
}

/**
 * A scroll that starts from rest begins as a flick: a quick strike, then the finger outruns the
 * content and leaves the glass still moving fast while the content coasts. More scroll turns it into a full stroke (`touching`).
 * Touch drags skip the flick, since the person's own finger is doing the dragging.
 */
function engageFromRest(
  state: HandGestureState,
  pushDir: 1 | -1,
  speedPx: number,
  input: GestureInput,
  config: GestureConfig,
) {
  if (input.isTouching) {
    engageScroll(state, pushDir, speedPx, input.inputSeq, config)
    return
  }
  state.phase = 'flick'
  state.pushDir = pushDir
  state._flickTime = 0
  state._flickContact = 0
  state._flickStartDepth = state.depth
  state._flickInputBase = state._prevInputDistance
  state._flickReleased = false
  state._flickVelocity = 0
  state._quietSeconds = 0
}

function engageScroll(
  state: HandGestureState,
  pushDir: 1 | -1,
  speedPx: number,
  inputSeq: number,
  config: GestureConfig,
) {
  state.pushDir = pushDir
  // If the finger is already past the comfortable start zone for this direction
  // (e.g., high up when scrolling down, or low down when scrolling up), animate back
  // behind the frosted glass first; otherwise land immediately onto the moving content.
  if (pushDir * state.fingerY > config.strokeHalfRange * REPO_START_THRESHOLD) {
    beginReposition(state, pushDir, speedPx, inputSeq, config)
  } else {
    state.phase = 'approach'
  }
}

/**
 * Advances the pointer-finger scrolling choreography by `dt` seconds.
 *
 * Strictly zero-slip coupling:
 * - While touching (and landing during `approach`), `fingerY` advances by the exact
 *   projective world-Y equivalent of `scrollDelta` (`pixelsToGlassWorldY`) and `strokeX`
 *   stays frozen, so the fingertip pad stays welded to the exact letter it touched.
 * - When reaching the edge of the swipe reach during active scrolling, the finger lifts
 *   away into the frost, animates back down/up behind the glass (`reposition`), and
 *   touches down again — aborting cleanly into `lift` without diving back to the glass
 *   if scrolling finishes mid-return.
 * - When scrolling stops, the finger lifts straight away off the glass and ignores dying
 *   scroll tails until a genuinely new scroll input arrives.
 * - A scroll from rest starts as a flick: the finger strikes, speeds up past the content,
 *   and leaves the glass still moving fast while the content coasts on behind it. Scrolling
 *   on turns it into a full stroke.
 * - A tap (`tapSeq` rising) reaches over in front of the control, presses the pad flat on it,
 *   then lifts away and drifts back to rest. A fresh scroll cuts the tap short.
 */
export function stepGesture(
  state: HandGestureState,
  input: GestureInput,
  rawDt: number,
  config: GestureConfig = DEFAULT_CONFIG,
): HandGestureState {
  const dt = clamp(rawDt, 0, 0.1)
  if (dt === 0) return state

  const range = Math.max(config.strokeHalfRange, 0.15)
  const idleY = range * IDLE_Y_FRACTION

  if (input.reducedMotion) {
    state.phase = 'idle'
    state.depth = config.idleDepth * 0.65
    state.press = 0
    state.dragDir = 0
    state.pointAmount = 0.72
    state.repositionArc = 0
    state.fingerY = 0
    state.strokeX = 0
    state.reachX = 0
    state.pointerLeanY = 0
    // The hand holds still, so a tap lands at once.
    if ((input.tapSeq ?? 0) > state._tapSeq) {
      state._tapSeq = input.tapSeq ?? 0
      state.tapContactSeq = state._tapSeq
    }
    return state
  }

  state.clock += dt
  if (input.inputSeq !== state._lastInputSeq) {
    state._lastInputSeq = input.inputSeq
    state._inputQuietSeconds = 0
  } else {
    state._inputQuietSeconds += dt
  }

  const deltaWorldY = pixelsToGlassWorldY(input.scrollDelta)
  const absSpeed = Math.max(
    Math.abs(input.scrollVelocity),
    dt > 0 ? Math.abs(input.scrollDelta) / dt : 0,
  )
  const isMoving = Math.abs(input.scrollDelta) > MOVE_DELTA_PX || absSpeed > STOP_SPEED_PX
  const hasDirection =
    Math.abs(input.scrollDelta) > MOVE_DELTA_PX || Math.abs(input.scrollVelocity) > STOP_SPEED_PX
  const currentDir: 1 | -1 = hasDirection
    ? (Math.abs(input.scrollDelta) > MOVE_DELTA_PX ? input.scrollDelta : input.scrollVelocity) > 0
      ? 1
      : -1
    : state.pushDir

  if (isMoving || input.isTouching) {
    state._quietSeconds = 0
  } else {
    state._quietSeconds += dt
  }

  // Fresh user scroll engagement: requires an actual new input event after the last lift
  // (preventing stale `activeInput` windows or dying Lenis / trackpad momentum tails from
  // briefly gesturing back toward the glass after scrolling is done).
  const hasFreshInput = input.inputSeq > state._gatedInputSeq
  const shouldEngage =
    isMoving &&
    (input.isTouching ||
      (hasFreshInput && (absSpeed >= ENGAGE_SPEED_PX || Math.abs(input.scrollDelta) >= 2.5)))

  const pointerTargetX = input.pointerActive ? clamp(input.pointerX, -1, 1) * 0.55 : 0
  const pointerTargetY = input.pointerActive ? clamp(input.pointerY ?? 0, -1, 1) : 0
  // Subtle vertical hover offset when the cursor drifts up/down while idle behind the glass.
  const idleTargetY = idleY + pointerTargetY * range * 0.18

  if ((input.tapSeq ?? 0) > state._tapSeq) {
    beginTap(state, input.tapSeq ?? 0, input.tapX ?? 0, input.tapY ?? 0, input.inputSeq, config)
  }

  switch (state.phase) {
    case 'idle': {
      state.repositionArc = smoothDamp(state.repositionArc, 0, 12, dt)
      state.depth = smoothDamp(state.depth, config.idleDepth, 6.5, dt)
      state.press = smoothDamp(state.press, 0, 14, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 0.55, 5, dt)
      state.dragDir = smoothDamp(state.dragDir, 0, 7, dt)
      state.fingerY = smoothDamp(state.fingerY, idleTargetY, 2.4, dt)
      state.strokeX = smoothDamp(state.strokeX, pointerTargetX, 3.5, dt)
      state.reachX = smoothDamp(state.reachX, 0, 3.5, dt)
      state.pointerLeanY = smoothDamp(state.pointerLeanY, pointerTargetY, 3.5, dt)

      if (shouldEngage) {
        engageFromRest(state, currentDir, absSpeed, input, config)
      }
      break
    }

    case 'approach': {
      state.repositionArc = smoothDamp(state.repositionArc, 0, 16, dt)
      if (hasDirection) state.pushDir = currentDir

      // Match content velocity 1:1 even while landing so touchdown has zero slip.
      state.fingerY = clamp(state.fingerY + deltaWorldY, -range * 1.04, range * 1.04)
      // Snap swiftly onto the glass (~65ms) while keeping X locked for clean contact.
      state.depth = smoothDamp(state.depth, 0, 38, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 1, 20, dt)
      state.press = smoothDamp(state.press, clamp(1 - state.depth / 0.08, 0, 0.65), 24, dt)
      state.dragDir = smoothDamp(
        state.dragDir,
        state.pushDir * clamp(absSpeed / 420, 0.25, 1),
        16,
        dt,
      )

      if (state.pushDir * state.fingerY >= range) {
        if (input.isTouching || absSpeed >= REPO_CONTINUE_SPEED_PX) {
          beginReposition(state, state.pushDir, absSpeed, input.inputSeq, config)
        } else {
          beginLift(state, input.inputSeq)
        }
      } else if (state.depth < 0.025) {
        state.depth = 0
        state.phase = 'touching'
      } else if (state._quietSeconds > RELEASE_QUIET_SECONDS) {
        beginLift(state, input.inputSeq)
      }
      break
    }

    case 'touching': {
      state.repositionArc = smoothDamp(state.repositionArc, 0, 16, dt)
      if (hasDirection) state.pushDir = currentDir

      // Strictly 1:1 projective lock to the scrolling content — zero slip, zero X drift.
      state.fingerY += deltaWorldY
      state.depth = 0
      state.pointAmount = smoothDamp(state.pointAmount, 1, 18, dt)

      const engagement = clamp(absSpeed / 360, 0.25, 1)
      state.press = smoothDamp(state.press, 0.65 + 0.35 * engagement, 22, dt)
      state.dragDir = smoothDamp(
        state.dragDir,
        isMoving ? state.pushDir * clamp(absSpeed / 400, 0.25, 1) : 0,
        14,
        dt,
      )

      // Hit the top/bottom limit of the swipe reach?
      if (state.pushDir * state.fingerY >= range) {
        state.fingerY = state.pushDir * range
        if (input.isTouching || absSpeed >= REPO_CONTINUE_SPEED_PX) {
          beginReposition(state, state.pushDir, absSpeed, input.inputSeq, config)
        } else {
          beginLift(state, input.inputSeq)
        }
      } else if (state._quietSeconds > RELEASE_QUIET_SECONDS && !input.isTouching) {
        beginLift(state, input.inputSeq)
      }
      break
    }

    case 'reposition': {
      // Mid-return direction reversal: pivot only if the new scroll is genuinely strong.
      if (
        hasDirection &&
        currentDir !== state.pushDir &&
        state._repoProgress > 0.12 &&
        (input.isTouching || absSpeed >= ENGAGE_SPEED_PX)
      ) {
        engageScroll(state, currentDir, absSpeed, input.inputSeq, config)
        break
      }

      const nextProgress = Math.min(
        1,
        state._repoProgress + dt / Math.max(state._repoDuration, 0.14),
      )

      // Before curving back inward toward the glass (second half of the arc, u > 0.45),
      // check whether scrolling is still genuinely underway. If scrolling has already finished,
      // stay back in the frost and settle to `lift` instead of gesturing briefly to the glass!
      const stillActivelyScrolling =
        input.isTouching ||
        absSpeed >= REPO_CONTINUE_SPEED_PX ||
        (hasFreshInput && absSpeed >= STOP_SPEED_PX * 1.5)

      if (nextProgress >= 0.45 && !stillActivelyScrolling) {
        state.repositionArc = 0
        beginLift(state, input.inputSeq)
        break
      }

      state._repoProgress = nextProgress
      const u = state._repoProgress
      const arc = Math.sin(Math.PI * u)

      state.repositionArc = arc
      // C1-smooth depth arc: stays away in the frost during the return travel, then curves
      // smoothly back onto the glass at u = 1.
      if (u <= 0.5) {
        state.depth =
          state._repoStartDepth + (config.repositionDepth - state._repoStartDepth) * arc
      } else {
        state.depth = config.repositionDepth * arc
      }

      state.press = smoothDamp(state.press, 0, 28, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 0.88 - 0.14 * arc, 14, dt)
      state.fingerY = state._repoFromY + (state._repoToY - state._repoFromY) * easeInOutCubic(u)
      const arcOffsetX = arc * 0.2 * state._repoSide
      state.strokeX = smoothDamp(
        state.strokeX,
        clamp(pointerTargetX + arcOffsetX, -0.85, 0.85),
        10,
        dt,
      )
      state.reachX = smoothDamp(state.reachX, 0, 10, dt)
      state.dragDir = smoothDamp(state.dragDir, -state.pushDir * 0.35 * arc, 12, dt)

      if (u >= 1) {
        state.repositionArc = 0
        if (stillActivelyScrolling) {
          state.depth = 0
          state.phase = 'touching'
        } else {
          beginLift(state, input.inputSeq)
        }
      }
      break
    }

    case 'lift': {
      state.repositionArc = smoothDamp(state.repositionArc, 0, 12, dt)
      state.depth = smoothDamp(state.depth, config.idleDepth, 9, dt)
      state.press = smoothDamp(state.press, 0, 26, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 0.6, 7, dt)
      state.dragDir = smoothDamp(state.dragDir, 0, 12, dt)

      // Lift straight away from the glass without sliding across the letter; only drift back
      // toward the resting hover position once the finger is clearly separated in the frost.
      if (state.depth > config.idleDepth * 0.55) {
        state.fingerY = smoothDamp(state.fingerY, idleTargetY, 2.6, dt)
        state.strokeX = smoothDamp(state.strokeX, pointerTargetX, 3.5, dt)
        state.reachX = smoothDamp(state.reachX, 0, 3.5, dt)
        state.pointerLeanY = smoothDamp(state.pointerLeanY, pointerTargetY, 3.5, dt)
      }

      if (shouldEngage) {
        engageFromRest(state, currentDir, absSpeed, input, config)
      } else if (Math.abs(state.depth - config.idleDepth) < 0.015) {
        state.phase = 'idle'
      }
      break
    }

    case 'flick': {
      state._flickTime += dt
      state.repositionArc = smoothDamp(state.repositionArc, 0, 16, dt)
      // Content speed along the flick, in world units per second.
      const contentSpeed = Math.max(0, (state.pushDir * deltaWorldY) / dt)

      if (!state._flickReleased) {
        const flickPx = (input.inputDistance ?? 0) - state._flickInputBase
        const stillFeeding = state._inputQuietSeconds < FLICK_QUIET_SECONDS
        // Continuing to scroll (past about a notch, or input still arriving when the flick
        // would let go) hands over to the regular stroke without lifting off.
        if (
          input.isTouching ||
          flickPx > FLICK_MAX_PX ||
          (state._flickContact >= FLICK_CONTACT_SECONDS && stillFeeding) ||
          state.pushDir * state.fingerY >= range
        ) {
          state.phase = state.depth === 0 ? 'touching' : 'approach'
          break
        }

        state.pointAmount = smoothDamp(state.pointAmount, 1, 24, dt)
        state.dragDir = smoothDamp(state.dragDir, state.pushDir, 18, dt)

        if (state.depth > 0) {
          // Strike: accelerate into the glass, carried along with the content as it lands.
          const k = clamp(state._flickTime / FLICK_LAND_SECONDS, 0, 1)
          state.depth = k >= 1 ? 0 : state._flickStartDepth * (1 - k * k)
          state.press = smoothDamp(state.press, 0.3 * k, 30, dt)
          state.fingerY += deltaWorldY
          state._flickVelocity = contentSpeed
          break
        }

        // On the glass the finger never trails the content and speeds up past it.
        state._flickContact += dt
        state._flickVelocity = Math.min(
          FLICK_PEAK_SPEED,
          Math.max(contentSpeed, state._flickVelocity + FLICK_ACCEL * dt),
        )
        state.fingerY += state.pushDir * state._flickVelocity * dt
        state.press = smoothDamp(state.press, 0.85, 30, dt)
        if (state._flickContact >= FLICK_CONTACT_SECONDS && !stillFeeding) {
          state._flickReleased = true
          state._flickTime = 0
          state._gatedInputSeq = input.inputSeq
        }
        break
      }

      // Off the glass: still speeding up as it lifts, then coasting to a stop deep in the frost
      // while the slower content glides on behind it.
      if (shouldEngage) {
        engageScroll(state, currentDir, absSpeed, input.inputSeq, config)
        break
      }
      if (state._flickTime < FLICK_PUSH_SECONDS) {
        state._flickVelocity = Math.min(FLICK_PEAK_SPEED, state._flickVelocity + FLICK_ACCEL * dt)
      } else {
        state._flickVelocity *= Math.exp(-FLICK_FOLLOW_DECAY * dt)
      }
      state.fingerY = clamp(
        state.fingerY + state.pushDir * state._flickVelocity * dt,
        -range * 1.3,
        range * 1.3,
      )
      state.depth = smoothDamp(state.depth, config.idleDepth, 10, dt)
      state.press = smoothDamp(state.press, 0, 40, dt)
      state.dragDir = smoothDamp(state.dragDir, 0, 8, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 0.7, 8, dt)
      if (state._flickTime >= FLICK_RELEASE_SECONDS) {
        beginLift(state, input.inputSeq)
      }
      break
    }

    case 'tap': {
      // A new scroll takes over at once; the tap counts as landed so its control still responds.
      if (shouldEngage) {
        state.tapContactSeq = state._tapSeq
        engageScroll(state, currentDir, absSpeed, input.inputSeq, config)
        break
      }

      // Content still coasting under the tap carries the target with it, 1:1 like a scroll touch.
      state._tapToY += deltaWorldY
      state._tapTime += dt
      state.repositionArc = smoothDamp(state.repositionArc, 0, 12, dt)
      state.dragDir = smoothDamp(state.dragDir, 0, 12, dt)
      state.pointerLeanY = smoothDamp(state.pointerLeanY, 0, 8, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 1, 12, dt)

      const t = state._tapTime
      if (t < state._tapReach) {
        // Reach over in front of the control. `strokeX` hands its share of X to `reachX` in step,
        // so the fingertip travels a straight line and lands exactly on the target.
        const k = t / state._tapReach
        const e = easeInOutCubic(k)
        state.fingerY = lerp(state._tapFromY, state._tapToY, e)
        state.reachX = lerp(state._tapFromX, state._tapToX, e)
        state.strokeX = state._tapFromStrokeX * (1 - e)
        state.depth = lerp(state._tapStartDepth, TAP_HOVER_DEPTH, e) + Math.sin(Math.PI * k) * state._tapArc
        state.press = smoothDamp(state.press, 0, 20, dt)
        break
      }

      state.fingerY = state._tapToY
      state.reachX = state._tapToX
      state.strokeX = 0
      const pressT = (t - state._tapReach) / TAP_PRESS_SECONDS
      if (pressT < 1) {
        // Accelerate into the glass rather than easing to a stop in front of it.
        state.depth = TAP_HOVER_DEPTH * (1 - pressT * pressT)
        state.press = smoothDamp(state.press, 0.35 * pressT, 30, dt)
        break
      }

      state.depth = 0
      state.press = smoothDamp(state.press, 1, 40, dt)
      state.tapContactSeq = state._tapSeq
      if (t >= state._tapReach + TAP_PRESS_SECONDS + TAP_HOLD_SECONDS) {
        // Lift straight off the control, then drift back to the resting pose.
        beginLift(state, input.inputSeq)
      }
      break
    }
  }

  state._prevInputDistance = input.inputDistance ?? 0
  return state
}
