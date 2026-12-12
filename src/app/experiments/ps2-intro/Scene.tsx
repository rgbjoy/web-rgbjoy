'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, StatsGl } from '@react-three/drei/webgpu'
import { Color, Fog, NoToneMapping } from 'three'

import { STARTUP_AUDIO } from './assets'
import { FOG_FAR, FOG_NEAR, PS2IntroScene } from './PS2Intro'
import styles from './page.module.css'

const FOG_COLOR = '#000000'

export default function Page() {
  const containerRef = useRef<HTMLElement>(null)
  const [showStats, setShowStats] = useState(true)
  // False until every asset has loaded and the shaders have compiled.
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'h' || event.key === 'H') {
        setShowStats((visible) => !visible)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Buffer the startup sound from the start, but play it as the scene fades in.
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    const audio = new Audio(STARTUP_AUDIO)
    audio.loop = false
    audio.preload = 'auto'
    audioRef.current = audio

    return () => {
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!ready || !audio) return

    let onInteract: (() => void) | null = null
    const playStartup = () => audio.play()

    // Browsers block sound until the visitor has interacted; then play on the first press.
    void playStartup().catch(() => {
      onInteract = () => {
        void playStartup().catch(() => {})
      }
      window.addEventListener('pointerdown', onInteract, { once: true })
    })

    return () => {
      if (onInteract) window.removeEventListener('pointerdown', onInteract)
    }
  }, [ready])

  return (
    <main ref={containerRef} className={styles.main}>
      <Canvas
        className={`${styles.canvas} ${ready ? styles.ready : ''}`}
        dpr={[1, 1.5]}
        camera={{
          position: [0, 6.5, 21],
          fov: 80,
          near: 0.1,
          far: 120,
        }}
        // WebGPU where the browser has it, three's WebGL 2 backend where it doesn't.
        // No tone mapping: the scene was tuned without it, under the old bloom composer.
        renderer={{ antialias: true, toneMapping: NoToneMapping }}
        onCreated={({ scene }) => {
          scene.background = new Color(FOG_COLOR)
          scene.fog = new Fog(FOG_COLOR, FOG_NEAR, FOG_FAR)
        }}
      >
        <PS2IntroScene onReady={onReady} />
        <OrbitControls
          target={[0, 3.4, 0]}
          enablePan={false}
          minDistance={6}
          maxDistance={40}
          maxPolarAngle={Math.PI / 2}
        />
        {showStats ? (
          <StatsGl parent={containerRef as RefObject<HTMLElement>} className={styles.stats} />
        ) : null}
      </Canvas>
    </main>
  )
}
