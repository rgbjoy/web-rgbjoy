'use client'

import { AdditiveBlending } from 'three'
import type { Node } from 'three/webgpu'
import {
  dot,
  float,
  length,
  exp,
  floor,
  fract,
  mix,
  positionWorld,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'

import { CHORD, UNFOLD, WAVE_SPEED, type Playback } from './sequence'

type Vec2Node = Node<'vec2'>

const CLOUD_RADIUS = 23

function hash(p: Vec2Node) {
  return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123))
}

function noise(p: Vec2Node) {
  const i = floor(p)
  const f = fract(p)
  const u = f.mul(f).mul(f.mul(-2).add(3))

  const a = hash(i)
  const b = hash(i.add(vec2(1, 0)))
  const c = hash(i.add(vec2(0, 1)))
  const d = hash(i.add(vec2(1, 1)))

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
}

/** Five octaves, unrolled into the shader. */
function fbm(start: Vec2Node) {
  let p = start
  let value: Node<'float'> = float(0)
  let amplitude = 0.5
  for (let octave = 0; octave < 5; octave += 1) {
    value = value.add(noise(p).mul(amplitude))
    p = p.mul(2.03)
    amplitude *= 0.5
  }
  return value
}

// Sample the same mist on the floor and on the base of each column. Sharing
// world coordinates and time keeps the clouds continuous at the join.
export function mistColor(playback: Playback) {
  const time = uniform(0).onFrameUpdate(() => playback.current.time)
  const wave = uniform(-100).onFrameUpdate(() => playback.current.wave)
  const flow = vec2(time.mul(0.03), time.mul(-0.024))
  const sampleUv = positionWorld.xz.mul(0.17).add(flow)

  const n1 = fbm(sampleUv)
  const n2 = fbm(sampleUv.mul(1.65).add(vec2(3.7, 2.1)).add(flow.mul(0.5)))
  const n = mix(n1, n2, 0.45)

  const blueMask = smoothstep(0.32, 0.78, n)
  const softMask = smoothstep(0.15, 0.55, n)

  const deepBlue = vec3(0.007, 0.026, 0.11)
  const blue = vec3(0.055, 0.19, 0.65)
  const radius = length(positionWorld.xz)
  const ripple = (start: number | Node<'float'>) => {
    const band = time.sub(start).mul(WAVE_SPEED).sub(radius).add(n.mul(2))
    return exp(band.mul(band).mul(-0.22))
  }
  const light = ripple(UNFOLD).add(ripple(CHORD)).add(ripple(wave))
  const color = mix(deepBlue, blue, blueMask).add(vec3(0.09, 0.66, 1.9).mul(light))

  const density = softMask.mul(0.18).add(blueMask.mul(0.66))
  const haze = vec3(0.002, 0.009, 0.038).mul(exp(radius.mul(-0.1)))

  // Broad, drifting patches thin out at different distances. Fade the glow
  // and the ripples together, reaching zero just inside the mesh perimeter.
  const drift = noise(sampleUv.mul(0.45))
  const fadeStart = mix(0.04, 0.32, drift)
  const fade = smoothstep(fadeStart, 0.98, radius.div(CLOUD_RADIUS)).oneMinus().pow(3)
  return color.mul(density).add(haze).mul(fade)
}

export function NoiseCloud({ mist }: { mist: Node<'vec3'> }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <circleGeometry args={[CLOUD_RADIUS, 64]} />
      <meshBasicNodeMaterial
        colorNode={mist}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        fog={false}
      />
    </mesh>
  )
}
