'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, StatsGl } from '@react-three/drei/webgpu'
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { Fog, NoToneMapping } from 'three'
import type { OrbitControls as Orbit } from 'three/addons/controls/OrbitControls.js'

import { STARTUP_AUDIO } from './assets'
import { FOG_FAR, FOG_NEAR } from './heightFog'
import { PS2IntroScene } from './PS2Intro'
import { cameraShot, SETTLED_TIME, type Playback } from './sequence'
import styles from './page.module.css'

type PlayerProps = {
  playback: Playback
  audio: RefObject<HTMLAudioElement | null>
  playing: boolean
}

function Director({ playback: playbackRef, audio, playing }: PlayerProps) {
  const controls = useRef<Orbit>(null)

  useFrame(
    ({ camera, size, delta }) => {
      const clock = playbackRef.current
      const previousTime = clock.time
      const track = audio.current
      // The soundtrack is the master clock when available. Continue in silence
      // when autoplay was denied or the track has finished.
      if (playing) {
        clock.time =
          track && !track.paused && !track.ended && track.readyState >= 2
            ? track.currentTime
            : clock.time + Math.min(delta, 0.1)
      }

      const orbit = controls.current
      if (!orbit) return
      const aspect = size.width / size.height
      const shot = cameraShot(clock.time, aspect)
      if (clock.manual) {
        // Dragging during the opening takes over the angle. Keep the relative
        // zoom and the pullback so the viewer still sees the field unfold.
        const previous = cameraShot(previousTime, aspect)
        camera.position.sub(orbit.target).multiplyScalar(shot.distance / previous.distance)
        orbit.target.y = shot.targetY
        camera.position.add(orbit.target)
        return
      }
      orbit.target.set(0, shot.targetY, 0)
      camera.position
        .setFromSphericalCoords(shot.distance, Math.PI / 2 - shot.elevation, shot.azimuth)
        .add(orbit.target)
      camera.lookAt(orbit.target)
    },
    { priority: 1 },
  )

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      minDistance={4}
      maxDistance={52}
      maxPolarAngle={Math.PI / 2}
    />
  )
}

type Sound = 'auto' | 'on' | 'muted' | 'blocked' | 'ended'

export default function Page() {
  const containerRef = useRef<HTMLElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const [showStats, setShowStats] = useState(false)
  const [ready, setReady] = useState(false)
  const [reducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [paused, setPaused] = useState(reducedMotion)
  const [sound, setSound] = useState<Sound>('auto')
  const playback: Playback = useRef({
    time: reducedMotion ? SETTLED_TIME : 0,
    manual: false,
    wave: -100,
  })
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'h' && !event.repeat && !event.metaKey && !event.ctrlKey) {
        setShowStats((visible) => !visible)
      }
    }

    const track = audio.current
    window.addEventListener('keydown', onKeyDown)
    return () => {
      track?.pause()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const startSound = useCallback(() => {
    const track = audio.current
    if (!track) return
    track.currentTime = playback.current.time
    void track
      .play()
      .then(() => setSound('on'))
      .catch((error) => {
        if (error.name !== 'AbortError') setSound('blocked')
      })
  }, [])

  const onReady = useCallback(() => {
    setReady(true)
    if (!reducedMotion) startSound()
  }, [reducedMotion, startSound])

  function replay(withSound = sound !== 'muted') {
    playback.current = { time: 0, manual: false, wave: -100 }
    setPaused(false)
    if (withSound) startSound()
  }

  function togglePause() {
    if (!paused) audio.current?.pause()
    else if (sound !== 'muted' && sound !== 'ended') startSound()
    setPaused(!paused)
  }

  function pastEnd() {
    const duration = audio.current?.duration
    return duration !== undefined && playback.current.time >= duration
  }

  function toggleSound() {
    if (sound === 'on') {
      audio.current?.pause()
      setSound('muted')
    } else if (sound === 'ended' || pastEnd()) {
      replay(true)
    } else {
      setPaused(false)
      startSound()
    }
  }

  const soundLabel =
    sound === 'on' ? 'Mute' : sound === 'ended' ? 'Replay with sound' : 'Enable sound'

  return (
    <main ref={containerRef} className={styles.main}>
      <audio ref={audio} src={STARTUP_AUDIO} preload="auto" onEnded={() => setSound('ended')} />
      <Canvas
        className={`${styles.canvas} ${ready ? styles.ready : ''}`}
        dpr={[1, 1.5]}
        frameloop={ready && paused && !showStats ? 'demand' : 'always'}
        camera={{ position: [0, 7, 18], fov: 47, near: 0.1, far: 120 }}
        renderer={{ antialias: true, toneMapping: NoToneMapping }}
        onCreated={({ scene }) => {
          scene.environmentIntensity = 0.4
          scene.fog = new Fog('#07112f', FOG_NEAR, FOG_FAR)
        }}
        onWheelCapture={() => {
          playback.current.manual = true
        }}
        onPointerDownCapture={(event) => {
          if (!event.isPrimary) {
            playback.current.manual = true
            drag.current = null
            return
          }
          drag.current = { x: event.clientX, y: event.clientY }
          if (sound === 'blocked' && !paused && !pastEnd()) startSound()
        }}
        onPointerMoveCapture={(event) => {
          const start = drag.current
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) {
            playback.current.manual = true
            drag.current = null
          }
        }}
        onPointerCancelCapture={() => {
          drag.current = null
        }}
        onPointerUpCapture={() => {
          if (drag.current && !paused) playback.current.wave = playback.current.time
          drag.current = null
        }}
      >
        <Director playback={playback} audio={audio} playing={ready && !paused} />
        <PS2IntroScene playback={playback} onReady={onReady} />
        {showStats ? (
          <StatsGl parent={containerRef as RefObject<HTMLElement>} className={styles.stats} />
        ) : null}
      </Canvas>
      {ready && (
        <div className={styles.controls} role="group" aria-label="Playback">
          <button
            type="button"
            onClick={() => replay()}
            aria-label="Replay intro"
            title="Replay intro"
          >
            <RotateCcw />
          </button>
          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Play' : 'Pause'}
            title={paused ? 'Play' : 'Pause'}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          <button type="button" onClick={toggleSound} aria-label={soundLabel} title={soundLabel}>
            {sound === 'on' ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
      )}
    </main>
  )
}
