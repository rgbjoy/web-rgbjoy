import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { abs, max, min, mix, normalWorld, positionLocal, smoothstep, vec3 } from 'three/tsl'

import { CHORD, crest, ease, FOCUS_Y, LIFT, type Playback } from './sequence'

const CRYSTALS = [
  { x: 0, y: FOCUS_Y, z: 0, size: 1.92, speed: 0.32, tilt: 0.53 },
  { x: -5.4, y: 7.9, z: -0.7, size: 1.16, speed: -0.21, tilt: 0.24 },
  { x: 5.65, y: 7.15, z: 0.8, size: 1.45, speed: 0.19, tilt: 0.91 },
  { x: 2.9, y: 7.8, z: -5.65, size: 1.1, speed: -0.26, tilt: 1.3 },
  { x: -2.75, y: 8.6, z: 5.3, size: 1.33, speed: 0.17, tilt: 0.72 },
]

// The second-largest local coordinate measures distance to the nearest
// edge on all six faces, even on the rounded bevels.
function glassDetail() {
  const p = abs(positionLocal)
  const edge = max(min(p.x, p.y), min(max(p.x, p.y), p.z))
  const bevel = smoothstep(0.45, 0.493, edge)
  const sky = normalWorld.y.mul(0.5).add(0.5)
  const reflection = mix(vec3(0.08, 0.16, 0.52), vec3(0.52, 1.35, 2.4), sky.pow(2))
  return reflection.mul(bevel.add(0.016))
}

export function Crystals({ playback }: { playback: Playback }) {
  const group = useRef<Group>(null)
  const geometry = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 3, 0.042), [])
  const detail = useMemo(() => glassDetail(), [])

  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(() => {
    const { time, wave } = playback.current
    const pulse = crest(time - LIFT, 0) + crest(time - CHORD, 0) + crest(time - wave, 0)
    group.current?.children.forEach((crystal, index) => {
      const { x, y, z, size, speed, tilt } = CRYSTALS[index]
      const release = index === 0 ? 1 : ease(2 + index * 0.27, 4.1 + index * 0.32, time)
      const spin = speed * (time + 2 * ease(1.8, 4.5, time))
      const drift = time * 0.41 + index * 1.7
      crystal.position.set(x, y - 2.1 * (1 - release) + 0.25 * Math.sin(drift), z)
      crystal.rotation.set(tilt + spin * 0.48, tilt * 0.6 + spin, 0.2 * Math.cos(drift))
      crystal.scale.setScalar(size * Math.max(0.001, release) * (1 + pulse * 0.09))
    })
  })

  return (
    <group ref={group}>
      {/* Draw glass before additive trails to keep the transmission buffer clean. */}
      {CRYSTALS.map(({ x }) => (
        <mesh key={x} geometry={geometry} renderOrder={-1}>
          <meshPhysicalNodeMaterial
            color="#aaccff"
            transmission={1}
            thickness={0.52}
            roughness={0.055}
            ior={1.47}
            fog={false}
            emissiveNode={detail}
            transparent
          />
        </mesh>
      ))}
    </group>
  )
}
