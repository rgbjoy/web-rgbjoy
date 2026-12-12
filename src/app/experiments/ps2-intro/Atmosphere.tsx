import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, Color, InstancedMesh, Object3D } from 'three'
import { positionView, smoothstep } from 'three/tsl'

import { horizon } from './heightFog'
import type { Playback } from './sequence'

const MOTES = 750

export function Atmosphere({ playback }: { playback: Playback }) {
  const dust = useRef<InstancedMesh>(null)
  const sky = useMemo(() => horizon(), [])

  useLayoutEffect(() => {
    const mesh = dust.current
    if (!mesh) return
    const point = new Object3D()
    const color = new Color()
    for (let i = 0; i < MOTES; i++) {
      const angle = i * 2.4
      const radius = 2 + Math.random() * 23
      const size = 0.008 + Math.random() ** 3 * 0.031
      point.position.set(radius * Math.cos(angle), Math.random() * 19 - 1, radius * Math.sin(angle))
      point.scale.set(size, size * 1.35, size)
      point.updateMatrix()
      mesh.setMatrixAt(i, point.matrix)
      mesh.setColorAt(i, color.set('#85bcff').multiplyScalar(0.18 + Math.random() ** 5 * 2.5))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [])

  const fade = useMemo(() => smoothstep(2, 7, positionView.z.negate()), [])

  useFrame(() => {
    if (!dust.current) return
    const t = playback.current.time
    dust.current.rotation.y = t * -0.022
    dust.current.position.y = Math.sin(t * 0.24) * 0.8
  })

  return (
    <>
      <mesh>
        <sphereGeometry args={[62, 32, 16]} />
        <meshBasicNodeMaterial colorNode={sky} side={BackSide} fog={false} depthWrite={false} />
      </mesh>
      <instancedMesh ref={dust} args={[undefined, undefined, MOTES]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicNodeMaterial
          opacityNode={fade}
          blending={AdditiveBlending}
          depthWrite={false}
          transparent
        />
      </instancedMesh>
    </>
  )
}
