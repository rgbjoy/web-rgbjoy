'use client'

import Lenis from 'lenis'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useReducedMotion } from '../../utilities/settings/useSettings'
import { Feed } from './Feed'
import { FrostedHandCanvas } from './FrostedHandCanvas'
import { wrappedScrollDelta } from './gesture'
import styles from './page.module.css'
import { createScrollBridge } from './tuning'

export default function Scene() {
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollBridge = useRef(createScrollBridge())
  const canvasDrivingRef = useRef(false)

  const [canvasReady, setCanvasReady] = useState(false)
  const onCanvasReady = useCallback(() => setCanvasReady(true), [])
  const onCanvasCreated = useCallback(() => {
    canvasDrivingRef.current = true
  }, [])

  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const wrapper = viewportRef.current
    const content = contentRef.current
    if (!wrapper || !content) return

    const bridge = scrollBridge.current
    bridge.viewportHeight = wrapper.clientHeight || window.innerHeight

    const lenis = new Lenis({
      wrapper,
      content,
      infinite: true,
      smoothWheel: true,
      syncTouch: true,
      // Exponential lerp without a short fixed duration lets discrete mouse-wheel notches
      // glide smoothly alongside the 1:1 locked fingertip instead of snapping in 60ms.
      lerp: reducedMotion ? 1 : 0.14,
      syncTouchLerp: reducedMotion ? 1 : 0.16,
      touchInertiaExponent: reducedMotion ? 1 : 1.25,
      respectReducedMotion: false,
      // Driven synchronously from R3F's useFrame (LenisTicker) so DOM scroll and 3D hand
      // composite on the exact same vsync with zero 1-frame slip.
      autoRaf: false,
      overscroll: false,
    })
    bridge.lenis = lenis

    // Fallback RAF until R3F's LenisTicker mounts (or if WebGL is unavailable).
    let fallbackRaf = 0
    const tickFallback = (time: number) => {
      if (canvasDrivingRef.current) return
      lenis.raf(time)
      fallbackRaf = requestAnimationFrame(tickFallback)
    }
    if (!canvasDrivingRef.current) {
      fallbackRaf = requestAnimationFrame(tickFallback)
    }

    let lastScroll = lenis.scroll

    const onVirtualScroll = () => {
      bridge.inputSeq += 1
      bridge.lastInputMs = performance.now()
      bridge.isTouching = Boolean(lenis.isTouching)
    }

    const onScroll = () => {
      const current = lenis.scroll
      const delta = wrappedScrollDelta(current, lastScroll, lenis.limit)
      lastScroll = current
      if (Math.abs(delta) > 0.001) {
        bridge.totalScroll += delta
      }
      bridge.isTouching = Boolean(lenis.isTouching)
    }

    const updatePointer = (event: PointerEvent) => {
      const bounds = wrapper.getBoundingClientRect()
      if (bounds.width > 0 && bounds.height > 0) {
        bridge.pointerX = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
        bridge.pointerY = 1 - ((event.clientY - bounds.top) / bounds.height) * 2
        bridge.pointerActive = true
      }
    }
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') bridge.pointerActive = false
    }
    const onWindowBlur = () => {
      bridge.pointerActive = false
      bridge.isTouching = false
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === ' ' && (event.target as HTMLElement).closest('button')) return

      const page = wrapper.clientHeight * 0.8
      let target: number
      switch (event.key) {
        case 'ArrowDown':
          target = lenis.targetScroll + 120
          break
        case 'ArrowUp':
          target = lenis.targetScroll - 120
          break
        case 'PageDown':
          target = lenis.targetScroll + page
          break
        case 'PageUp':
          target = lenis.targetScroll - page
          break
        case ' ':
          target = lenis.targetScroll + (event.shiftKey ? -page : page)
          break
        case 'Home':
          target = 0
          break
        case 'End':
          target = lenis.limit - page
          break
        default:
          return
      }
      event.preventDefault()
      bridge.inputSeq += 1
      bridge.lastInputMs = performance.now()
      lenis.scrollTo(target, { immediate: reducedMotion, programmatic: false })
    }

    lenis.on('scroll', onScroll)
    lenis.on('virtual-scroll', onVirtualScroll)

    const resizeObserver = new ResizeObserver(() => {
      bridge.viewportHeight = wrapper.clientHeight || window.innerHeight
      lenis.resize()
      lastScroll = lenis.scroll
    })
    resizeObserver.observe(wrapper)
    resizeObserver.observe(content)

    wrapper.addEventListener('pointermove', updatePointer)
    wrapper.addEventListener('pointerdown', updatePointer)
    wrapper.addEventListener('pointerleave', onPointerLeave)
    wrapper.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onWindowBlur)

    return () => {
      cancelAnimationFrame(fallbackRaf)
      resizeObserver.disconnect()
      wrapper.removeEventListener('pointermove', updatePointer)
      wrapper.removeEventListener('pointerdown', updatePointer)
      wrapper.removeEventListener('pointerleave', onPointerLeave)
      wrapper.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onWindowBlur)
      bridge.lenis = null
      lenis.destroy()
    }
  }, [reducedMotion])

  return (
    <main
      className={styles.main}
      aria-label="Behind the Glass — an all-black photo feed seen mirrored from inside the screen while a hand on the other side scrolls it with its pointer finger."
    >
      <div className={styles.stage} data-ready={canvasReady} aria-hidden="true">
        <FrostedHandCanvas
          className={styles.canvas}
          scrollBridge={scrollBridge}
          reducedMotion={reducedMotion}
          onReady={onCanvasReady}
          onCanvasCreated={onCanvasCreated}
        />
      </div>

      <div
        ref={viewportRef}
        className={styles.viewport}
        tabIndex={0}
        role="region"
        aria-label="Endless feed. Scroll or use the arrow keys to see the hand push the glass."
      >
        <div ref={contentRef}>
          <Feed />
        </div>
      </div>

      <p className={styles.hint}>Scroll endlessly ↕</p>
    </main>
  )
}
