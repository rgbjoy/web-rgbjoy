'use client'

import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei/webgpu'
import { useRenderPipeline } from '@react-three/tsl'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  Color,
  EquirectangularReflectionMapping,
  InstancedMesh,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { abs, fwidth, max, min, smoothstep, texture, uv, vec3 } from 'three/tsl'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'

import { Atmosphere } from './Atmosphere'
import { Crystals } from './Crystals'
import { LightTrails } from './LightTrails'
import { CHORD, crest, ease, LIFT, UNFOLD, type Playback } from './sequence'
import { CONCRETE_TEXTURE, ENVIRONMENT_HDR } from './assets'
import { heightFogOutput } from './heightFog'
import { NoiseCloud, mistColor } from './NoiseCloud'
import { fbm2 } from './perlin2d'
import { boxWorldUv } from './boxWorldMap'

// --- Grid of concrete columns -------------------------------------------

const GRID_COLS = 9
const GRID_ROWS = 14
const SPACING = 1.4
const COLUMN_WIDTH = 1
const COLUMN_DEPTH = 1
const MIN_HEIGHT = 1.3
const MAX_HEIGHT = 5.15

const GRID_WIDTH = (GRID_COLS - 1) * SPACING
const GRID_DEPTH = (GRID_ROWS - 1) * SPACING
/** Perlin scale — lower = larger rectangular void regions. */
const VOID_NOISE_SCALE = 0.9
/** Cells with fbm below this are left empty. */
const VOID_THRESHOLD = 0.4
const SHADE_MIN = 0.5
const SHADE_MAX = 1.0
const CONCRETE_TILE = 0.45

// Seeded pseudo-random — one seed per page load, stable within the session.
function seededRandom(seed: number) {
  let state = seed % 2147483647
  if (state <= 0) state += 2147483646
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}

type Column = {
  x: number
  z: number
  height: number
  radius: number
  shade: number
  phase: number
  pulseSpeed: number
}

function makeColumns(seed: number): Column[] {
  const rng = seededRandom(seed)
  const noiseOffsetX = rng() * 200
  const noiseOffsetY = rng() * 200
  const columns: Column[] = []

  for (let col = 0; col < GRID_COLS; col += 1) {
    for (let row = 0; row < GRID_ROWS; row += 1) {
      const gridNoise = fbm2(
        col * VOID_NOISE_SCALE + noiseOffsetX,
        row * VOID_NOISE_SCALE + noiseOffsetY,
      )
      if (gridNoise < VOID_THRESHOLD) continue

      const x = col * SPACING - GRID_WIDTH / 2
      const z = row * SPACING - GRID_DEPTH / 2
      const radius = Math.hypot(x, z)
      const height =
        (MIN_HEIGHT + rng() * (MAX_HEIGHT - MIN_HEIGHT)) * (1 - 0.35 * ease(5.8, 10, radius))
      const shade =
        SHADE_MIN + ((gridNoise - VOID_THRESHOLD) / (1 - VOID_THRESHOLD)) * (SHADE_MAX - SHADE_MIN)
      const phase = rng() * Math.PI * 2
      const pulseSpeed = 0.22 + rng() * 0.24
      columns.push({ x, z, height, radius, shade, phase, pulseSpeed })
    }
  }

  return columns
}

const dummy = new Object3D()
const shadeColor = new Color()

function ConcreteColumns({
  playback,
  mist,
}: {
  playback: Playback
  mist: ReturnType<typeof mistColor>
}) {
  const meshRef = useRef<InstancedMesh>(null)
  const concreteMap = useTexture(CONCRETE_TEXTURE, (map) => {
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.colorSpace = SRGBColorSpace
  })
  const [columns] = useState(() => makeColumns((Math.random() * 0x7fffffff) | 0))
  const columnCount = columns.length
  const material = useMemo(() => {
    const concrete = new MeshStandardNodeMaterial({
      color: '#ffffff',
      metalness: 0.42,
      roughness: 0.39,
      // The height fog below replaces the scene fog on the columns.
      fog: false,
    })
    // World-space UVs per face, so the concrete keeps its scale as columns stretch.
    concrete.colorNode = texture(concreteMap, boxWorldUv(CONCRETE_TILE))
    // A narrow sheen on the upper lip and the two exposed vertical edges.
    const edge = abs(uv().sub(0.5))
    const footprint = fwidth(uv())
    const lip = max(
      smoothstep(footprint.x.max(0.018).negate().add(0.5), 0.5, edge.x),
      smoothstep(footprint.y.max(0.007).negate().add(0.5), 0.5, edge.y),
    )
    concrete.emissiveNode = vec3(0.017, 0.044, 0.118)
      .mul(lip)
      .add(vec3(0.002, 0.005, 0.018))
    concrete.outputNode = heightFogOutput(mist)
    return concrete
  }, [concreteMap, mist])

  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return

    const { time, wave } = playback.current
    columns.forEach((column, index) => {
      const { radius } = column
      const age = time - LIFT - radius * 0.16
      const rise = ease(0, 1.65, age)
      const pulse = 0.16 * Math.sin(time * column.pulseSpeed + column.phase)
      const energy =
        crest(time - UNFOLD, radius) * 0.45 +
        crest(time - CHORD, radius) +
        crest(time - wave, radius)
      const height = 0.001 + rise * (column.height * (1 + pulse) + energy * 1.22)
      dummy.position.set(column.x, height / 2, column.z)
      dummy.scale.set(COLUMN_WIDTH, height, COLUMN_DEPTH)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)

      const k = column.shade
      shadeColor.setRGB(k * 0.19 + energy * 0.29, k * 0.29 + energy * 1.6, k * 0.64 + energy * 3)
      mesh.setColorAt(index, shadeColor)
    })

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, material, columnCount]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
  )
}

// --- Bloom ---------------------------------------------------------------

const BLOOM_STRENGTH = 0.43
const BLOOM_RADIUS = 0.28
const BLOOM_THRESHOLD = 0.28
const BLOOM_SMOOTHING = 0.5

/** Adds bloom on top of the scene pass for as long as it's mounted. */
function Bloom() {
  useRenderPipeline(({ renderPipeline, passes }) => {
    const sceneColor = passes.scenePass.getTextureNode()
    // Keep close passes of the point lights from flooding the whole frame.
    const glow = bloom(min(sceneColor, 8), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD)
    glow.smoothWidth.value = BLOOM_SMOOTHING
    renderPipeline.outputNode = sceneColor.add(glow)
  })
  return null
}

// --- Loading -------------------------------------------------------------

// Start both downloads as soon as this module loads, before the canvas and its
// renderer exist. The components below then find them in the loader cache.
useTexture.preload(CONCRETE_TEXTURE)
useLoader.preload(HDRLoader, ENVIRONMENT_HDR)

function Reflections() {
  const environment = useLoader(HDRLoader, ENVIRONMENT_HDR)
  useEffect(() => () => environment.dispose(), [environment])
  return (
    <primitive
      object={environment}
      attach="environment"
      mapping={EquirectangularReflectionMapping}
    />
  )
}

/** Frames drawn out of sight after compiling, to build the passes and pipelines. */
const WARMUP_FRAMES = 3

/**
 * Mounts with the rest of the scene, so only once every asset has loaded.
 * Compiles the scene's shaders, draws a few frames while the canvas is still
 * hidden, then reports ready, so the intro fades in whole and without hitches.
 */
function ReadyWhenCompiled({ onReady }: { onReady: () => void }) {
  const renderer = useThree((state) => state.renderer)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const framesLeft = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    renderer
      .compileAsync(scene, camera)
      // A failed precompile only costs a hitch; the frames below still compile.
      .catch(() => {})
      .then(() => {
        if (!cancelled) framesLeft.current = WARMUP_FRAMES
      })
    return () => {
      cancelled = true
    }
  }, [renderer, scene, camera])

  useFrame(() => {
    if (framesLeft.current === null) return
    framesLeft.current -= 1
    if (framesLeft.current > 0) return
    framesLeft.current = null
    onReady()
  })

  return null
}

// --- Scene ---------------------------------------------------------------

export function PS2IntroScene({ onReady, playback }: { onReady: () => void; playback: Playback }) {
  const mist = useMemo(() => mistColor(playback), [playback])
  return (
    // One boundary, so nothing pops in on its own.
    <Suspense fallback={null}>
      <Reflections />

      <Atmosphere playback={playback} />
      <directionalLight position={[-5, 8, -4]} color="#8fc7ff" intensity={1.1} />
      <ConcreteColumns playback={playback} mist={mist} />
      <NoiseCloud mist={mist} />

      <Crystals playback={playback} />
      <LightTrails playback={playback} />
      <Bloom />
      <ReadyWhenCompiled onReady={onReady} />
    </Suspense>
  )
}
