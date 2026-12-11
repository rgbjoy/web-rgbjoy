'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import GUI from 'lil-gui'
import { Suspense, useEffect, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'

import { FrostedPass } from './FrostedPass'
import { createGestureState, type HandGestureState } from './gesture'
import { HandRig } from './HandRig'
import {
  CAMERA_FOV,
  CAMERA_Z,
  cameraFovFor,
  GLASS_Z,
  LOOK,
  MOTION,
  type ScrollBridge,
} from './tuning'

const KEY_POSITION: [number, number, number] = [2.8, 3.2, 3.4]
const RIM_POSITION: [number, number, number] = [-3.4, 1.4, -2.6]
const FILL_POSITION: [number, number, number] = [-1.8, -1.5, 4.2]

/**
 * Advances Lenis at the very top of R3F's animation frame (priority 2, before HandRig at
 * priority 1 and FrostedPass at render) so the DOM list and the 3D fingertip move on the
 * exact same vsync with zero frame lag.
 */
function LenisTicker({ scrollBridge }: { scrollBridge: React.RefObject<ScrollBridge> }) {
  useFrame(
    () => {
      scrollBridge.current.lenis?.raf(performance.now())
    },
    { priority: 2 },
  )
  return null
}

/**
 * Sizes the view to the window at one fixed scale, so the hand is the same size on every screen
 * (see `GLASS_UNITS_PER_PX`).
 * Runs first in the frame (priority 3) whenever the canvas height changes.
 */
function CameraFraming() {
  const framedHeight = useRef(-1)
  useFrame(
    ({ camera, size }) => {
      if (size.height === framedHeight.current || !(camera instanceof PerspectiveCamera)) return
      framedHeight.current = size.height
      camera.fov = cameraFovFor(size.height)
      camera.updateProjectionMatrix()
    },
    { priority: 3 },
  )
  return null
}

type StageProps = {
  scrollBridge: React.RefObject<ScrollBridge>
  reducedMotion: boolean
  onReady: () => void
}

function Stage({ scrollBridge, reducedMotion, onReady }: StageProps) {
  const gesture = useRef<HandGestureState>(
    createGestureState({
      idleDepth: MOTION.idleDepth,
      repositionDepth: MOTION.repositionDepth,
      strokeHalfRange: MOTION.strokeHalfRange,
    }),
  )

  return (
    <>
      <LenisTicker scrollBridge={scrollBridge} />
      <CameraFraming />
      <hemisphereLight args={['#f0f0ee', '#444444', 0.9]} />
      <directionalLight
        position={KEY_POSITION}
        intensity={2.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
      />
      <directionalLight position={RIM_POSITION} intensity={1.35} />
      <directionalLight position={FILL_POSITION} intensity={0.75} />
      <Suspense fallback={null}>
        <HandRig
          glassZ={GLASS_Z}
          scrollBridge={scrollBridge}
          gesture={gesture}
          reducedMotion={reducedMotion}
          onReady={onReady}
        />
      </Suspense>
      <FrostedPass glassZ={GLASS_Z} gesture={gesture} frozen={reducedMotion} />
    </>
  )
}

type FrostedHandCanvasProps = {
  scrollBridge: React.RefObject<ScrollBridge>
  reducedMotion: boolean
  onReady: () => void
  onCanvasCreated?: () => void
  className?: string
}

export function FrostedHandCanvas({
  scrollBridge,
  reducedMotion,
  onReady,
  onCanvasCreated,
  className,
}: FrostedHandCanvasProps) {
  // Hidden-by-default tuning panel (press H to toggle), matching Frosted Glass.
  useEffect(() => {
    const gui = new GUI({ title: 'Behind the Glass' })

    const glass = gui.addFolder('Frosted Glass')
    glass.add(LOOK, 'blurScale', 0.4, 2.2, 0.02).name('Blur strength')
    glass.add(LOOK, 'haze', 0.1, 1.5, 0.02).name('Depth haze')
    glass.add(LOOK, 'deepDensity', 0.08, 0.85, 0.02).name('Deepest ink')
    glass.add(LOOK, 'contactBoost', 0, 0.8, 0.01).name('Contact press')
    glass.add(LOOK, 'contactShade', 0.3, 1.8, 0.01).name('Contact shade')
    glass.add(LOOK, 'frost', 0, 0.12, 0.004).name('Frost dapple')
    glass.add(LOOK, 'refraction', 0, 3.5, 0.05).name('Etch scatter')
    glass.add(LOOK, 'grain', 0, 0.05, 0.002).name('Film grain')
    glass.open()

    const tone = gui.addFolder('Monochrome')
    tone.addColor(LOOK, 'glassTop').name('Glass top')
    tone.addColor(LOOK, 'glassBottom').name('Glass bottom')
    tone.addColor(LOOK, 'inkDark').name('Ink dark')
    tone.addColor(LOOK, 'inkLight').name('Ink light')
    tone.addColor(LOOK, 'contactTone').name('Contact tone')

    const hand = gui.addFolder('Hand Motion')
    hand.add(MOTION, 'idleDepth', 0.12, 0.85, 0.02).name('Idle distance')
    hand.add(MOTION, 'repositionDepth', 0.15, 0.85, 0.02).name('Return arc depth')
    hand.add(MOTION, 'strokeHalfRange', 0.2, 0.65, 0.02).name('Swipe reach')
    hand.add(MOTION, 'pointerFollow', 0, 0.6, 0.02).name('Pointer follow')

    let hidden = true
    const setHidden = (value: boolean) => {
      hidden = value
      gui.domElement.style.display = value ? 'none' : ''
    }
    setHidden(true)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.key.toLowerCase() !== 'h') return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return
      setHidden(!hidden)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      gui.destroy()
    }
  }, [])

  return (
    <Canvas
      className={className}
      shadows
      dpr={[1, 2]}
      camera={{
        position: [0, 0, CAMERA_Z],
        fov: CAMERA_FOV,
        near: 0.2,
        far: 18,
      }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ camera }) => {
        camera.lookAt(new Vector3(0, 0, 0))
        onCanvasCreated?.()
      }}
      fallback={null}
    >
      <Stage
        scrollBridge={scrollBridge}
        reducedMotion={reducedMotion}
        onReady={onReady}
      />
    </Canvas>
  )
}
