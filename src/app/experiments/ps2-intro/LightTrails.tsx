import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Vector3,
  type Group,
} from 'three'
import { abs, exp, length, pow, uv, vec3 } from 'three/tsl'

import {
  CHORD,
  crest,
  ease,
  LIGHTS,
  lightPosition,
  type LightPath,
  type Playback,
} from './sequence'

const STEPS = 96

// Each cross section has two vertices. Reuse the buffers and change only
// positions as the ribbon turns to face the camera.
function ribbonGeometry() {
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array((STEPS + 1) * 6), 3)
  geometry.setAttribute('position', position.setUsage(DynamicDrawUsage))
  const uvs = []
  const indices = []
  for (let i = 0; i <= STEPS; i++) {
    uvs.push(-1, i / STEPS, 1, i / STEPS)
    if (i === STEPS) break
    const j = 2 * i
    indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  }
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  return geometry
}

function createTrail(light: LightPath) {
  const geometry = ribbonGeometry()
  const positions = geometry.getAttribute('position')
  const point = new Vector3()
  const previous = new Vector3()
  const side = new Vector3()
  const eye = new Vector3()

  function update(t: number, camera: Vector3, head: Vector3) {
    const wide = ease(2.8, 7, t)
    const duration = 1.02 + 2.47 * wide
    lightPosition(previous, light, t - duration - duration / STEPS)
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS
      lightPosition(point, light, t - duration * (1 - u))
      eye.subVectors(camera, point)
      side
        .subVectors(point, previous)
        .cross(eye)
        .normalize()
        .multiplyScalar((0.035 + 0.13 * u) * (1 + 0.6 * wide))
      positions.setXYZ(i * 2, point.x - side.x, point.y - side.y, point.z - side.z)
      positions.setXYZ(i * 2 + 1, point.x + side.x, point.y + side.y, point.z + side.z)
      previous.copy(point)
    }
    head.copy(point)
    positions.needsUpdate = true
  }

  // White-hot filament with a softer veil of saturated color around it.
  const { r: red, g: green, b: blue } = new Color(light.color)
  const tint = vec3(red, green, blue)
  const across = abs(uv().x)
  const core = exp(across.mul(across).mul(-70))
  const veil = pow(across.oneMinus(), 3)
  const ribbon = tint.mul(core.mul(2.4).add(veil.mul(0.34))).mul(uv().y.pow(1.55))
  const p = abs(uv().sub(0.5)).mul(2)
  const r = length(p)
  const star = exp(p.x.mul(-9).sub(p.y.mul(82))).add(exp(p.y.mul(-16).sub(p.x.mul(74))))
  const halo = tint
    .mul(exp(r.mul(-5.8)).mul(0.58).add(star.mul(2.5)))
    .add(vec3(1).mul(exp(r.mul(-44)).mul(4)))
  return { geometry, update, ribbon, halo }
}

function Comet({ light, playback }: { light: LightPath; playback: Playback }) {
  const head = useRef<Group>(null)
  const trail = useMemo(() => createTrail(light), [light])

  useEffect(() => () => trail.geometry.dispose(), [trail])

  useFrame(({ camera }) => {
    if (!head.current) return
    const { time, wave } = playback.current
    trail.update(time, camera.position, head.current.position)
    head.current.quaternion.copy(camera.quaternion)
    head.current.scale.setScalar(
      1 + 0.35 * ease(2.8, 7, time) + 0.5 * (crest(time - CHORD, 0) + crest(time - wave, 0)),
    )
  })

  return (
    <>
      <mesh geometry={trail.geometry} frustumCulled={false}>
        <meshBasicNodeMaterial
          colorNode={trail.ribbon}
          side={DoubleSide}
          transparent
          forceSinglePass
          depthWrite={false}
          blending={AdditiveBlending}
          fog={false}
        />
      </mesh>
      <group ref={head}>
        <pointLight color={light.color} intensity={20} distance={12} decay={2} />
        <mesh>
          <planeGeometry args={[1.9, 1.9]} />
          <meshBasicNodeMaterial
            colorNode={trail.halo}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
            fog={false}
          />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.046, 12, 12]} />
          <meshBasicMaterial color={[7, 6, 5]} fog={false} />
        </mesh>
      </group>
    </>
  )
}

export function LightTrails({ playback }: { playback: Playback }) {
  return LIGHTS.map((light) => <Comet key={light.color} light={light} playback={playback} />)
}
