'use client'

import { useEffect, useMemo } from 'react'
import { AdditiveBlending, DoubleSide } from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import {
  abs,
  dot,
  float,
  floor,
  fract,
  mix,
  positionWorld,
  sin,
  smoothstep,
  time,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'

type Vec2Node = Node<'vec2'>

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

type MistBounds = {
  opacity: number
  innerHalfWidth: number
  outerHalfWidth: number
  innerHalfDepth: number
  outerHalfDepth: number
}

/** Drifting blue mist, faded out past the grid and toward the plane's edges. */
function mistColor({
  opacity,
  innerHalfWidth,
  outerHalfWidth,
  innerHalfDepth,
  outerHalfDepth,
}: MistBounds) {
  const flow = vec2(time.mul(0.03), time.mul(-0.024))
  const sampleUv = positionWorld.xz.mul(0.17).add(flow)

  const n1 = fbm(sampleUv)
  const n2 = fbm(sampleUv.mul(1.65).add(vec2(3.7, 2.1)).add(flow.mul(0.5)))
  const n = mix(n1, n2, 0.45)

  const blueMask = smoothstep(0.32, 0.78, n)
  const softMask = smoothstep(0.15, 0.55, n)

  const deepBlue = vec3(0.02, 0.07, 0.22)
  const blue = vec3(0.06, 0.16, 0.48)
  const color = mix(deepBlue, blue, blueMask)

  const gridX = smoothstep(innerHalfWidth, outerHalfWidth, abs(positionWorld.x)).oneMinus()
  const gridZ = smoothstep(innerHalfDepth, outerHalfDepth, abs(positionWorld.z)).oneMinus()
  const planeUv = uv()
  const edgeFade = smoothstep(0, 0.18, planeUv.x)
    .mul(smoothstep(1, 0.82, planeUv.x))
    .mul(smoothstep(0, 0.18, planeUv.y))
    .mul(smoothstep(1, 0.82, planeUv.y))

  const alpha = softMask
    .mul(0.35)
    .add(blueMask.mul(0.55))
    .mul(gridX)
    .mul(gridZ)
    .mul(edgeFade)
    .mul(opacity)

  // Premultiplied, then blended additively with source alpha, as the GLSL version was.
  return vec4(color.mul(alpha), alpha)
}

export type NoiseCloudProps = {
  width: number
  depth: number
  /** World Y of the mist plane, just above the ground. */
  y?: number
  opacity?: number
  innerHalfWidth: number
  outerHalfWidth: number
  innerHalfDepth: number
  outerHalfDepth: number
}

export function NoiseCloud({
  width,
  depth,
  y = 0.06,
  opacity = 0.42,
  innerHalfWidth,
  outerHalfWidth,
  innerHalfDepth,
  outerHalfDepth,
}: NoiseCloudProps) {
  const material = useMemo(() => {
    const mist = new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: false,
    })
    mist.fragmentNode = mistColor({
      opacity,
      innerHalfWidth,
      outerHalfWidth,
      innerHalfDepth,
      outerHalfDepth,
    })
    return mist
  }, [opacity, innerHalfWidth, outerHalfWidth, innerHalfDepth, outerHalfDepth])

  useEffect(() => () => material.dispose(), [material])

  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3} material={material}>
      <planeGeometry args={[width, depth, 1, 1]} />
    </mesh>
  )
}
