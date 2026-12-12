import { Vector3 } from 'three'
import { expect, test } from 'vitest'

import {
  cameraShot,
  crest,
  FOCUS_Y,
  LIGHTS,
  lightPosition,
  SETTLED_TIME,
  WAVE_SPEED,
} from './sequence'

test('the camera starts on the glass and pulls back to the towers in both orientations', () => {
  for (const aspect of [16 / 9, 9 / 16]) {
    const start = cameraShot(0, aspect)
    const wide = cameraShot(SETTLED_TIME, aspect)
    expect(start.targetY).toBe(FOCUS_Y)
    expect(wide.targetY).toBeLessThan(FOCUS_Y)
    expect(wide.distance).toBeGreaterThan(start.distance * 2)
    expect(cameraShot(SETTLED_TIME + 1, aspect).azimuth).toBeGreaterThan(wide.azimuth)
  }
  expect(cameraShot(0, 9 / 16).distance).toBeGreaterThan(cameraShot(0, 16 / 9).distance)
})

test('a crest travels outwards at the speed of the mist and leaves the field at rest', () => {
  expect(crest(0.1, 0)).toBe(1)
  expect(crest(0.1, WAVE_SPEED)).toBe(0)
  expect(crest(1.1, 0)).toBe(0)
  expect(crest(1.1, WAVE_SPEED)).toBeCloseTo(1)
  expect(crest(3, WAVE_SPEED)).toBe(0)
})

test('each trail has a usable history on frame one and returns to it after replay', () => {
  for (const light of LIGHTS) {
    const head = new Vector3()
    const start = lightPosition(head, light, 0).clone()
    expect(lightPosition(head, light, -1).distanceTo(start)).toBeGreaterThan(1)
    const wide = lightPosition(head, light, SETTLED_TIME)
    expect(Math.hypot(wide.x, wide.z)).toBeGreaterThan(5)
    expect(lightPosition(head, light, 0)).toEqual(start)
  }
})
