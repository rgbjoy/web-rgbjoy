import { GLASS_WORLD_HEIGHT } from './tuning'

export type GesturePhase = 'idle' | 'approach' | 'touching' | 'reposition' | 'lift'

export type GestureInput = {
  /** Signed CSS pixels scrolled since the previous frame (> 0 = scrolling down list, page moves UP). */
  scrollDelta: number
  /** Current signed scroll velocity in CSS px/s. */
  scrollVelocity: number
  /** Monotonic counter incremented only when a real user scroll event (wheel, touch, key) occurs. */
  inputSeq: number
  /** True when user scroll input (wheel, touch, or key) occurred recently. */
  activeInput: boolean
  /** True while a touch gesture is physically held down. */
  isTouching: boolean
  /** Normalized pointer coordinates in [-1, 1] (+X right, +Y up). */
  pointerX: number
  pointerY?: number
  /** Whether a pointer is currently inside the viewport. */
  pointerActive: boolean
  /** Viewport height in CSS pixels (used for exact 1:1 projective world-Y coupling). */
  viewportHeight: number
  /** Respect reduced motion preference. */
  reducedMotion: boolean
}

export type GestureConfig = {
  idleDepth: number
  repositionDepth: number
  strokeHalfRange: number
}

export type HandGestureState = {
  phase: GesturePhase
  /** Exact vertical fingertip position on the glass plane in world units (+Y is up). */
  fingerY: number
  /** Normalized horizontal hand offset in [-1, 1] (+1 is right); frozen while touching so X never slips. */
  strokeX: number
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
}

const DEFAULT_CONFIG: GestureConfig = {
  idleDepth: 0.46,
  repositionDepth: 0.5,
  strokeHalfRange: 0.46,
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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const smoothDamp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt))
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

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
 * Converts a CSS pixel scroll delta into the exact vertical world-unit displacement
 * on the frosted glass plane (`z = 0`) so the fingertip stays 1:1 welded to the content.
 */
export function pixelsToGlassWorldY(deltaPx: number, viewportHeight: number): number {
  return (deltaPx / Math.max(viewportHeight, 1)) * GLASS_WORLD_HEIGHT
}

export function createGestureState(config: GestureConfig = DEFAULT_CONFIG): HandGestureState {
  const idleY = config.strokeHalfRange * IDLE_Y_FRACTION
  return {
    phase: 'idle',
    fingerY: idleY,
    strokeX: 0,
    pointerLeanY: 0,
    depth: config.idleDepth,
    press: 0,
    dragDir: 0,
    pointAmount: 0.55,
    repositionArc: 0,
    pushDir: 1,
    clock: 0,
    _quietSeconds: 0,
    _repoProgress: 0,
    _repoDuration: 0.26,
    _repoFromY: idleY,
    _repoToY: -config.strokeHalfRange * STROKE_START_FRACTION,
    _repoStartDepth: config.idleDepth,
    _repoSide: 1,
    _gatedInputSeq: 0,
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
    state.pointerLeanY = 0
    return state
  }

  state.clock += dt

  const deltaWorldY = pixelsToGlassWorldY(input.scrollDelta, input.viewportHeight)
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

  switch (state.phase) {
    case 'idle': {
      state.repositionArc = smoothDamp(state.repositionArc, 0, 12, dt)
      state.depth = smoothDamp(state.depth, config.idleDepth, 6.5, dt)
      state.press = smoothDamp(state.press, 0, 14, dt)
      state.pointAmount = smoothDamp(state.pointAmount, 0.55, 5, dt)
      state.dragDir = smoothDamp(state.dragDir, 0, 7, dt)
      state.fingerY = smoothDamp(state.fingerY, idleTargetY, 2.4, dt)
      state.strokeX = smoothDamp(state.strokeX, pointerTargetX, 3.5, dt)
      state.pointerLeanY = smoothDamp(state.pointerLeanY, pointerTargetY, 3.5, dt)

      if (shouldEngage) {
        engageScroll(state, currentDir, absSpeed, input.inputSeq, config)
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
        state.pointerLeanY = smoothDamp(state.pointerLeanY, pointerTargetY, 3.5, dt)
      }

      if (shouldEngage) {
        engageScroll(state, currentDir, absSpeed, input.inputSeq, config)
      } else if (Math.abs(state.depth - config.idleDepth) < 0.015) {
        state.phase = 'idle'
      }
      break
    }
  }

  return state
}
