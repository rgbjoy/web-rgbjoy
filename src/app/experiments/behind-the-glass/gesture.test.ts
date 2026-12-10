import { describe, expect, test } from 'vitest'

import {
  createGestureState,
  pixelsToGlassWorldY,
  stepGesture,
  wrappedScrollDelta,
  type GestureInput,
} from './gesture'

const baseInput = (overrides: Partial<GestureInput> = {}): GestureInput => ({
  scrollDelta: 0,
  scrollVelocity: 0,
  inputSeq: 0,
  activeInput: false,
  isTouching: false,
  pointerX: 0,
  pointerActive: false,
  viewportHeight: 900,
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
    const viewportHeight = 900

    // Land on the glass with an initial scroll down.
    for (let i = 0; i < 10; i++) {
      stepGesture(
        state,
        baseInput({
          scrollDelta: 4,
          scrollVelocity: 240,
          inputSeq: i + 1,
          activeInput: true,
          viewportHeight,
        }),
        1 / 60,
      )
    }
    expect(state.phase).toBe('touching')

    const startY = state.fingerY
    const lockedX = state.strokeX
    const deltas = [9, 14, 6, -5, 12, 0, 8]

    let expectedTotalPx = 0
    let seq = 10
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
          viewportHeight,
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
      pixelsToGlassWorldY(expectedTotalPx, viewportHeight),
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
})
