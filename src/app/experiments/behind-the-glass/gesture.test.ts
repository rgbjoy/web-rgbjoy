import { describe, expect, test } from 'vitest'

import {
  clientToGlassWorld,
  createGestureState,
  pixelsToGlassWorldY,
  stepGesture,
  wrappedScrollDelta,
  type GestureInput,
} from './gesture'
import { CAMERA_FOV, cameraFovFor, FRAMING_HEIGHT_PX } from './tuning'

const baseInput = (overrides: Partial<GestureInput> = {}): GestureInput => ({
  scrollDelta: 0,
  scrollVelocity: 0,
  inputSeq: 0,
  activeInput: false,
  isTouching: false,
  pointerX: 0,
  pointerActive: false,
  reducedMotion: false,
  ...overrides,
})

describe('behind-the-glass scroll gesture', () => {
  test('wraps Lenis infinite scroll deltas cleanly across the loop seam', () => {
    expect(wrappedScrollDelta(12, 2390, 2400)).toBe(22)
    expect(wrappedScrollDelta(2385, 10, 2400)).toBe(-25)
    expect(wrappedScrollDelta(520, 500, 2400)).toBe(20)
  })

  test('hovers peacefully behind the glass when idle', () => {
    const state = createGestureState()
    for (let i = 0; i < 120; i++) stepGesture(state, baseInput(), 1 / 60)
    expect(state.phase).toBe('idle')
    expect(state.depth).toBeGreaterThan(0.4)
    expect(state.press).toBeLessThan(0.01)
  })

  test('stays strictly 1:1 locked to the scrolling content in Y and frozen in X while touching', () => {
    const state = createGestureState()

    // Land on the glass with an initial scroll down; steady input turns the opening flick into a stroke.
    for (let i = 0; i < 20 && state.phase !== 'touching'; i++) {
      stepGesture(
        state,
        baseInput({
          scrollDelta: 4,
          scrollVelocity: 240,
          inputSeq: i + 1,
          activeInput: true,
        }),
        1 / 60,
      )
    }
    expect(state.phase).toBe('touching')

    const startY = state.fingerY
    const lockedX = state.strokeX
    const deltas = [9, 14, 6, -5, 12, 0, 8]

    let expectedTotalPx = 0
    let seq = 20
    for (const delta of deltas) {
      expectedTotalPx += delta
      if (delta !== 0) seq += 1
      stepGesture(
        state,
        baseInput({
          scrollDelta: delta,
          scrollVelocity: delta * 60,
          inputSeq: seq,
          activeInput: delta !== 0,
          pointerX: 0.9,
          pointerActive: true,
        }),
        1 / 60,
      )
      expect(state.phase).toBe('touching')
      expect(state.depth).toBe(0)
      // Zero horizontal slip even while pointer moves across the screen.
      expect(state.strokeX).toBe(lockedX)
    }

    // Exact projective match to the total CSS pixels scrolled — zero sliding.
    expect(state.fingerY - startY).toBeCloseTo(
      pixelsToGlassWorldY(expectedTotalPx),
      6,
    )
  })

  test('lifts straight away without sliding across the content when scrolling stops', () => {
    const state = createGestureState()
    for (let i = 0; i < 15; i++) {
      stepGesture(
        state,
        baseInput({ scrollDelta: 6, scrollVelocity: 360, inputSeq: i + 1, activeInput: true }),
        1 / 60,
      )
    }
    expect(state.phase).toBe('touching')
    const stopY = state.fingerY

    // During the initial lift off the glass, fingerY holds welded in place until safely separated.
    for (let i = 0; i < 14; i++) {
      stepGesture(state, baseInput({ inputSeq: 15 }), 1 / 60)
      if (state.depth < 0.24) {
        expect(state.fingerY).toBeCloseTo(stopY, 6)
      }
    }

    for (let i = 0; i < 90; i++) stepGesture(state, baseInput({ inputSeq: 15 }), 1 / 60)
    expect(state.phase).toBe('idle')
    expect(state.depth).toBeGreaterThan(0.4)
  })

  test('does not briefly gesture back toward the glass when scrolling stops mid-reposition', () => {
    const state = createGestureState()
    let seq = 0

    // Scroll continuously until the finger hits the top edge and enters reposition.
    while (state.phase !== 'reposition' && seq < 120) {
      seq += 1
      stepGesture(
        state,
        baseInput({ scrollDelta: 10, scrollVelocity: 600, inputSeq: seq, activeInput: true }),
        1 / 60,
      )
    }
    expect(state.phase).toBe('reposition')

    // Stop scrolling right after entering reposition (with a brief decaying Lenis tail).
    let maxDepthReached = state.depth
    let reEnteredContactAfterApex = false
    for (let i = 0; i < 120; i++) {
      const tailSpeed = i < 12 ? 55 * Math.exp(-i * 0.3) : 0
      stepGesture(
        state,
        baseInput({
          scrollDelta: tailSpeed / 60,
          scrollVelocity: tailSpeed,
          inputSeq: seq,
          activeInput: false,
        }),
        1 / 60,
      )
      maxDepthReached = Math.max(maxDepthReached, state.depth)
      if (maxDepthReached > 0.35 && state.depth < 0.25) {
        reEnteredContactAfterApex = true
      }
    }

    // Must never dive back toward the glass after scrolling stopped.
    expect(reEnteredContactAfterApex).toBe(false)
    expect(state.phase).toBe('idle')
  })

  test('does not re-engage the glass on a dying coast or stale activeInput window after lifting', () => {
    const state = createGestureState()
    for (let i = 0; i < 20; i++) {
      stepGesture(
        state,
        baseInput({ scrollDelta: 6, scrollVelocity: 360, inputSeq: i + 1, activeInput: true }),
        1 / 60,
      )
    }
    expect(state.phase).toBe('touching')

    // Stop input until lift begins.
    for (let i = 0; i < 15; i++) {
      stepGesture(state, baseInput({ inputSeq: 20 }), 1 / 60)
    }
    expect(state.phase).toBe('lift')

    // Simulate a lingering coast + stale activeInput (same inputSeq = 20, no new user event).
    for (let i = 0; i < 40; i++) {
      stepGesture(
        state,
        baseInput({
          scrollDelta: 0.7,
          scrollVelocity: 42,
          inputSeq: 20,
          activeInput: i < 8,
        }),
        1 / 60,
      )
      expect(state.phase).not.toBe('approach')
      expect(state.phase).not.toBe('touching')
    }
  })

  test('continuously scrolling down loops cleanly: pull up -> lift away -> animate down -> touch -> pull up', () => {
    const state = createGestureState()
    let sawTouching = false
    let sawRepositionDown = false
    let maxRepoDepth = 0
    let reTouchedLow = false

    for (let i = 0; i < 180; i++) {
      stepGesture(
        state,
        baseInput({ scrollDelta: 10, scrollVelocity: 600, inputSeq: i + 1, activeInput: true }),
        1 / 60,
      )
      if (state.phase === 'touching') {
        if (sawRepositionDown && state.fingerY < -0.25) reTouchedLow = true
        sawTouching = true
      }
      if (state.phase === 'reposition') {
        sawRepositionDown = true
        maxRepoDepth = Math.max(maxRepoDepth, state.depth)
      }
    }

    expect(sawTouching).toBe(true)
    expect(sawRepositionDown).toBe(true)
    expect(maxRepoDepth).toBeGreaterThan(0.42)
    expect(reTouchedLow).toBe(true)
  })

  test('scrolling up pulls down 1:1 and loops back up behind the glass', () => {
    const state = createGestureState()
    let sawReposition = false
    let pulledDown = false

    for (let i = 0; i < 180; i++) {
      const prevY = state.fingerY
      stepGesture(
        state,
        baseInput({ scrollDelta: -10, scrollVelocity: -600, inputSeq: i + 1, activeInput: true }),
        1 / 60,
      )
      if (state.phase === 'reposition') sawReposition = true
      if (state.phase === 'touching' && state.fingerY < prevY - 0.01) pulledDown = true
    }

    expect(sawReposition).toBe(true)
    expect(pulledDown).toBe(true)
  })

  test('stays still in reduced motion mode', () => {
    const state = createGestureState()
    stepGesture(
      state,
      baseInput({
        scrollDelta: 20,
        scrollVelocity: 1200,
        inputSeq: 1,
        activeInput: true,
        reducedMotion: true,
      }),
      1 / 60,
    )
    expect(state.phase).toBe('idle')
    expect(state.press).toBe(0)
    expect(state.fingerY).toBe(0)
  })

  /** One wheel notch: a single input event, then Lenis gliding the content to a stop. */
  const notch = (state: ReturnType<typeof createGestureState>, px: number, seq: number, frames: number) => {
    const phases: string[] = []
    let remaining = px
    let contactPx = 0
    let movedAfterRelease = 0
    let fingerTravel = 0
    let contentTravel = 0
    let touched = false
    for (let i = 0; i < frames; i++) {
      const delta = remaining * 0.14
      remaining -= delta
      const wasTouching = state.depth === 0
      const fingerBefore = state.fingerY
      stepGesture(
        state,
        baseInput({
          scrollDelta: delta,
          scrollVelocity: delta * 60,
          inputSeq: seq,
          inputDistance: seq * px,
          activeInput: i < 10,
        }),
        1 / 60,
      )
      phases.push(state.phase)
      // From touchdown until the flick hands over to the slow drift back to rest.
      if (state.depth === 0) touched = true
      if (touched && state.phase === 'flick') {
        fingerTravel += state.fingerY - fingerBefore
        contentTravel += pixelsToGlassWorldY(delta)
      }
      if (wasTouching && state.depth === 0) contactPx += delta
      if (state.phase === 'lift' || (state.phase === 'flick' && state.depth > 0 && contactPx > 0)) {
        movedAfterRelease += delta
      }
    }
    return { phases, contactPx, movedAfterRelease, fingerTravel, contentTravel }
  }

  test('one wheel notch flicks: strikes, outruns the content, and lets go while it coasts', () => {
    const state = createGestureState()
    for (let i = 0; i < 30; i++) stepGesture(state, baseInput(), 1 / 60)

    const { phases, contactPx, movedAfterRelease, fingerTravel, contentTravel } = notch(
      state,
      100,
      1,
      120,
    )
    expect(phases[0]).toBe('flick')
    expect(phases).not.toContain('touching')
    expect(phases).not.toContain('approach')
    // Touched the glass, but only for part of the glide, and let go with content still moving.
    expect(contactPx).toBeGreaterThan(3)
    expect(movedAfterRelease).toBeGreaterThan(10)
    // The finger flicks up well past the content it scrolled.
    expect(fingerTravel).toBeGreaterThan(contentTravel * 2)
    expect(state.phase).toBe('idle')
    expect(state.depth).toBeGreaterThan(0.4)
  })

  test('a notch at a time flicks each time', () => {
    const state = createGestureState()
    for (let i = 0; i < 30; i++) stepGesture(state, baseInput(), 1 / 60)
    for (let seq = 1; seq <= 3; seq++) {
      const { phases } = notch(state, 100, seq, 50)
      expect(phases[0]).toBe('flick')
      expect(phases).not.toContain('touching')
    }
  })

  test('a flick held in place by more scrolling becomes a full stroke without lifting', () => {
    const state = createGestureState()
    for (let i = 0; i < 30; i++) stepGesture(state, baseInput(), 1 / 60)

    let lifted = false
    let sawTouching = false
    let landed = false
    for (let i = 0; i < 40; i++) {
      stepGesture(
        state,
        baseInput({
          scrollDelta: 5,
          scrollVelocity: 300,
          inputSeq: i + 1,
          inputDistance: (i + 1) * 5,
          activeInput: true,
        }),
        1 / 60,
      )
      if (state.phase === 'touching') sawTouching = true
      // Once on the glass it never leaves it while the scroll keeps coming.
      if (state.depth === 0) landed = true
      if (landed && state.depth > 0) lifted = true
    }
    expect(sawTouching).toBe(true)
    expect(lifted).toBe(false)
  })

  test('a big jump (more than a notch) is a full stroke straight away', () => {
    const state = createGestureState()
    for (let i = 0; i < 30; i++) stepGesture(state, baseInput(), 1 / 60)
    const { phases } = notch(state, 400, 1, 20)
    expect(phases[0]).toBe('flick')
    expect(phases.slice(1, 6)).not.toContain('flick')
  })

  test('shows the glass at one scale on every window, so the hand never changes size', () => {
    expect(cameraFovFor(FRAMING_HEIGHT_PX)).toBeCloseTo(CAMERA_FOV, 6)
    // Shorter windows show less glass and taller ones more, rather than resizing the hand.
    expect(cameraFovFor(700)).toBeLessThan(CAMERA_FOV)
    expect(cameraFovFor(2000)).toBeGreaterThan(CAMERA_FOV)
  })

  test('maps client points onto the glass plane from the view centre', () => {
    const bounds = { left: 0, top: 0, width: 1600, height: 900 }
    expect(clientToGlassWorld(800, 450, bounds)).toEqual({ x: 0, y: 0 })
    const corner = clientToGlassWorld(800 + 450, 0, bounds)
    expect(corner.y).toBeCloseTo(pixelsToGlassWorldY(450), 6)
    expect(corner.x).toBeCloseTo(corner.y, 6)
  })

  test('taps a control: reaches over, presses flat on it, then drifts back to rest', () => {
    const state = createGestureState()
    for (let i = 0; i < 60; i++) stepGesture(state, baseInput(), 1 / 60)
    const restY = state.fingerY

    const tap = { tapSeq: 1, tapX: -0.45, tapY: 0.62 }
    let touchedAt = -1
    for (let i = 0; i < 60 && touchedAt < 0; i++) {
      stepGesture(state, baseInput(tap), 1 / 60)
      if (state.depth === 0) touchedAt = i
    }

    expect(touchedAt).toBeGreaterThan(5)
    expect(state.phase).toBe('tap')
    expect(state.tapContactSeq).toBe(1)
    // Lands exactly on the control.
    expect(state.reachX + state.strokeX * 0.24).toBeCloseTo(-0.45, 6)
    expect(state.fingerY).toBeCloseTo(0.62, 6)

    let maxPress = state.press
    for (let i = 0; i < 6; i++) {
      stepGesture(state, baseInput(tap), 1 / 60)
      maxPress = Math.max(maxPress, state.press)
    }
    expect(maxPress).toBeGreaterThan(0.8)

    for (let i = 0; i < 240; i++) stepGesture(state, baseInput(tap), 1 / 60)
    expect(state.phase).toBe('idle')
    expect(state.depth).toBeGreaterThan(0.4)
    expect(Math.abs(state.reachX)).toBeLessThan(0.01)
    expect(state.fingerY).toBeCloseTo(restY, 2)
  })

  test('a tap lands on its control even while the content is still coasting', () => {
    const state = createGestureState()
    let coastedPx = 0
    for (let i = 0; i < 90 && state.depth > 0; i++) {
      const delta = 3 * Math.exp(-i * 0.04)
      coastedPx += delta
      stepGesture(
        state,
        baseInput({ tapSeq: 1, tapX: 0.3, tapY: 0.1, scrollDelta: delta }),
        1 / 60,
      )
    }
    expect(state.depth).toBe(0)
    expect(state.fingerY).toBeCloseTo(0.1 + pixelsToGlassWorldY(coastedPx), 6)
  })

  test('a fresh scroll cuts a tap short and still reports it as landed', () => {
    const state = createGestureState()
    for (let i = 0; i < 6; i++) {
      stepGesture(state, baseInput({ tapSeq: 1, tapX: 0.3, tapY: 0.4 }), 1 / 60)
    }
    expect(state.phase).toBe('tap')
    expect(state.tapContactSeq).toBe(0)

    stepGesture(
      state,
      baseInput({ tapSeq: 1, scrollDelta: 8, scrollVelocity: 480, inputSeq: 1, activeInput: true }),
      1 / 60,
    )
    expect(state.phase).not.toBe('tap')
    expect(state.tapContactSeq).toBe(1)
  })

  test('a tap lands at once in reduced motion mode', () => {
    const state = createGestureState()
    stepGesture(state, baseInput({ tapSeq: 1, tapX: 0.3, tapY: 0.4, reducedMotion: true }), 1 / 60)
    expect(state.tapContactSeq).toBe(1)
    expect(state.reachX).toBe(0)
  })
})
