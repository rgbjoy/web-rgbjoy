import type { RefObject } from 'react'
import { MathUtils, type Vector3 } from 'three'

export const FOCUS_Y = 7.4
export const SETTLED_TIME = 13

// Times in startup.mp3. The second phrase echoes the first, then the sustained
// chord at 9s opens up into the much slower, continuous orbit.
export const LIFT = 2.02
export const UNFOLD = 4.48
export const CHORD = 9.05
export const WAVE_SPEED = 8.7

export function ease(from: number, to: number, t: number) {
  return MathUtils.smoothstep(t, from, to)
}

export function cameraShot(t: number, aspect: number) {
  const pullback = ease(1.55, 7.7, t)
  const descend = ease(6.5, 13.5, t)
  const portrait = 1 - ease(0.45, 1.35, aspect)
  const distance =
    (6.8 - 0.7 * ease(0, 2, t) + 19.1 * pullback - 2.25 * descend) *
    (1 + portrait * (0.81 + 0.24 * pullback))

  return {
    distance,
    targetY: FOCUS_Y - 4.6 * pullback + 0.85 * descend,
    azimuth: -0.72 + 1.28 * ease(-1, 9, t) + t * 0.042,
    elevation: 0.06 + 0.52 * ease(0.4, 6.6, t) - 0.28 * descend + 0.065 * Math.sin(t * 0.22),
  }
}

// A soft, travelling crest. Every column samples the same wave a little later
// according to its distance from the impact.
export function crest(age: number, distance: number) {
  const arrival = age - distance / WAVE_SPEED
  return ease(-0.15, 0.1, arrival) * (1 - ease(0.1, 1.05, arrival))
}

export const LIGHTS = [
  { color: '#ff2248', phase: 0, speed: 0.38, radius: 7.6, tilt: 1.8 },
  { color: '#ffa52c', phase: 2.15, speed: -0.32, radius: 6.1, tilt: -1.4 },
  { color: '#16ffae', phase: 3.2, speed: 0.31, radius: 6.8, tilt: 1.5 },
  { color: '#9b51ff', phase: 5.18, speed: -0.39, radius: 8.1, tilt: -1.7 },
]

export type LightPath = (typeof LIGHTS)[number]

// Evaluate past positions too, so that tails are already drawn on frame one,
// take the same path at any frame rate and never streak across a replay.
export function lightPosition(out: Vector3, light: LightPath, t: number) {
  const { radius, tilt, speed, phase } = light
  const spread = ease(LIFT + phase * 0.12, 5.55 + phase * 0.15, t)
  // Smoothly decelerate the tight opening orbits as the paths expand.
  const fast = Math.min(t, LIFT) - 0.25 * Math.max(0, 1 - Math.abs(t - LIFT)) ** 2
  const angle = phase + speed * (t + 4 * fast + 4 * ease(LIFT, 5.6, t) + 2.8 * ease(8.4, 11, t))
  const reach = 2.03 + (radius - 2.03) * spread + 0.62 * spread * Math.cos(angle * 2 + phase)
  const height = FOCUS_Y - 1.92 * spread
  return out.set(
    Math.cos(angle) * reach,
    height + tilt * Math.sin(angle * 1.5 + phase) * (0.65 + spread * 0.45),
    Math.sin(angle) * reach * (0.92 + 0.3 * spread),
  )
}

export type Playback = RefObject<{ time: number; manual: boolean; wave: number }>
