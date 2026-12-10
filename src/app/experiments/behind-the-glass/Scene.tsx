'use client'

import Lenis, { type VirtualScrollData } from 'lenis'
import { ArrowRight } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useReducedMotion } from '../../utilities/settings/useSettings'
import { ENTRIES } from '../endless-scroll/entries'
import { useTouchSelection } from '../endless-scroll/useTouchSelection'
import { FrostedHandCanvas } from './FrostedHandCanvas'
import { wrappedScrollDelta } from './gesture'
import styles from './page.module.css'
import { createScrollBridge } from './tuning'

// Returning through client navigation keeps the names visible. A fresh load
// plays the entrance again, so reloading remains an easy way to see it.
let namesIntroPlayed = false

export default function Scene() {
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const selectButtonRef = useRef<HTMLButtonElement>(null)
  const selectedRef = useRef<number | null>(null)
  const scrollBridge = useRef(createScrollBridge())
  const canvasDrivingRef = useRef(false)

  const [selected, setSelected] = useState(0)
  const [activeVisible, setActiveVisible] = useState(false)
  const [canvasReady, setCanvasReady] = useState(false)
  const onCanvasReady = useCallback(() => setCanvasReady(true), [])
  const onCanvasCreated = useCallback(() => {
    canvasDrivingRef.current = true
  }, [])

  const reducedMotion = useReducedMotion()
  const touchSelection = useTouchSelection()

  const selectEntry = useCallback((index: number) => {
    if (selectedRef.current === index) return
    selectedRef.current = index
    setSelected(index)
    setActiveVisible(true)
  }, [])

  const clearSelection = useCallback(() => {
    if (selectedRef.current === null) return
    selectedRef.current = null
    setActiveVisible(false)
  }, [])

  useLayoutEffect(() => {
    const wrapper = viewportRef.current
    const content = contentRef.current
    if (!wrapper || !content) return

    const finishIntro = () => {
      if (content.dataset.intro === 'done') return
      content.dataset.intro = 'done'
      namesIntroPlayed = true
    }
    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined
    if (
      reducedMotion ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      namesIntroPlayed ||
      navigation?.type === 'back_forward'
    ) {
      finishIntro()
      return
    }

    content.dataset.intro = 'running'
    const onAnimationEnd = (event: AnimationEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest<HTMLElement>('[data-entry-index]')?.dataset.entryIndex ===
          String(ENTRIES.length - 1)
      ) {
        finishIntro()
      }
    }

    content.addEventListener('animationend', onAnimationEnd)
    wrapper.addEventListener('wheel', finishIntro, { passive: true })
    wrapper.addEventListener('pointerdown', finishIntro, { passive: true })
    wrapper.addEventListener('keydown', finishIntro)
    return () => {
      content.removeEventListener('animationend', onAnimationEnd)
      wrapper.removeEventListener('wheel', finishIntro)
      wrapper.removeEventListener('pointerdown', finishIntro)
      wrapper.removeEventListener('keydown', finishIntro)
    }
  }, [reducedMotion])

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
    let ignoreNextScroll = false

    const names = Array.from(content.querySelectorAll<HTMLElement>('[data-entry-index]'))
    const firstName = names[0]
    const firstLabel = firstName.querySelector<HTMLElement>('[data-name-label]')!
    const setArrowSettled = (settled: boolean) => {
      const button = selectButtonRef.current
      if (button) button.dataset.settled = String(settled)
    }
    setArrowSettled(false)

    const getCenteredName = () => {
      const viewport = wrapper.getBoundingClientRect()
      const first = firstLabel.getBoundingClientRect()
      const rowHeight = firstName.getBoundingClientRect().height
      const center = viewport.top + viewport.height / 2
      const slot = Math.round((center - (first.top + first.height / 2)) / rowHeight)
      const name = names[Math.max(0, Math.min(names.length - 1, slot))]
      return { name, viewport, center }
    }

    const selectCenteredName = () => {
      const { name, viewport } = getCenteredName()
      selectEntry(Number(name.dataset.entryIndex))

      const button = selectButtonRef.current
      if (!button) return
      const label = name.querySelector<HTMLElement>('[data-name-label]')!.getBoundingClientRect()
      const buttonWidth = button.offsetWidth
      const buttonHeight = button.offsetHeight
      const x = Math.min(label.right + 12, viewport.right - buttonWidth - 18)
      const y = label.top + label.height / 2 - buttonHeight / 2
      button.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }

    let snapTimer: ReturnType<typeof setTimeout> | undefined
    let snapping = false
    const scheduleSnap = (delay = 140) => {
      clearTimeout(snapTimer)
      if (!touchSelection || snapping) return
      snapTimer = setTimeout(() => {
        if (lenis.isTouching || lenis.isScrolling || content.dataset.intro !== 'done') return

        const { name, center } = getCenteredName()
        const label = name.querySelector<HTMLElement>('[data-name-label]')!.getBoundingClientRect()
        const offset = label.top + label.height / 2 - center
        if (Math.abs(offset) < 1) {
          selectCenteredName()
          setArrowSettled(true)
          return
        }

        setArrowSettled(false)
        snapping = true
        lenis.scrollTo(lenis.scroll + offset, {
          immediate: reducedMotion,
          duration: 0.18,
          easing: (progress) => 1 - Math.pow(1 - progress, 3),
          onComplete: () => {
            snapping = false
            selectCenteredName()
            scheduleSnap(16)
          },
        })
      }, delay)
    }
    const cancelSnap = () => {
      clearTimeout(snapTimer)
      snapping = false
      setArrowSettled(false)
    }

    const onVirtualScroll = ({ event }: VirtualScrollData) => {
      bridge.inputSeq += 1
      bridge.lastInputMs = performance.now()
      bridge.isTouching = Boolean(lenis.isTouching)
      if (touchSelection) {
        cancelSnap()
        if (event.type === 'touchend') scheduleSnap()
      }
    }

    const onIntroEnd = () => {
      if (content.dataset.intro === 'done') scheduleSnap(16)
    }

    const onNameClick = (event: MouseEvent) => {
      if (!touchSelection || !(event.target instanceof HTMLElement)) return
      const name = event.target.closest<HTMLElement>('[data-entry-index]')
      if (!name) return

      cancelSnap()
      snapping = true
      const viewport = wrapper.getBoundingClientRect()
      const label = name.querySelector<HTMLElement>('[data-name-label]')!.getBoundingClientRect()
      const offset = label.top + label.height / 2 - (viewport.top + viewport.height / 2)
      bridge.inputSeq += 1
      bridge.lastInputMs = performance.now()
      lenis.scrollTo(lenis.scroll + offset, {
        immediate: reducedMotion,
        duration: 0.18,
        easing: (progress) => 1 - Math.pow(1 - progress, 3),
        onComplete: () => {
          snapping = false
          selectCenteredName()
          scheduleSnap(16)
        },
      })
    }

    let pointer: { x: number; y: number } | null = null
    const updatePointer = (event: PointerEvent) => {
      const bounds = wrapper.getBoundingClientRect()
      if (bounds.width > 0 && bounds.height > 0) {
        bridge.pointerX = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
        bridge.pointerY = 1 - ((event.clientY - bounds.top) / bounds.height) * 2
        bridge.pointerActive = true
      }
      if (event.pointerType === 'mouse') {
        pointer = { x: event.clientX, y: event.clientY }
      }
    }
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        pointer = null
        bridge.pointerActive = false
      }
      if (!touchSelection) clearSelection()
    }
    const onWindowBlur = () => {
      bridge.pointerActive = false
      bridge.isTouching = false
    }

    const onScroll = () => {
      const current = lenis.scroll
      if (ignoreNextScroll) {
        ignoreNextScroll = false
        lastScroll = current
      } else {
        const delta = wrappedScrollDelta(current, lastScroll, lenis.limit)
        lastScroll = current
        if (Math.abs(delta) > 0.001) {
          bridge.totalScroll += delta
        }
        bridge.isTouching = Boolean(lenis.isTouching)
      }

      if (touchSelection) {
        selectCenteredName()
        if (!lenis.isScrolling && !lenis.isTouching) scheduleSnap()
        else {
          clearTimeout(snapTimer)
          setArrowSettled(false)
        }
        return
      }
      if (!pointer) return
      const row = document
        .elementFromPoint(pointer.x, pointer.y)
        ?.closest<HTMLElement>('[data-entry-index]')
      if (row) selectEntry(Number(row.dataset.entryIndex))
      else clearSelection()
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
      cancelSnap()
      bridge.inputSeq += 1
      bridge.lastInputMs = performance.now()
      lenis.scrollTo(target, { immediate: reducedMotion, programmatic: false })
    }

    lenis.on('scroll', onScroll)
    lenis.on('virtual-scroll', onVirtualScroll)

    const onResize = () => {
      bridge.viewportHeight = wrapper.clientHeight || window.innerHeight
      setArrowSettled(false)
      lenis.resize()
      lastScroll = lenis.scroll
      if (content.dataset.intro !== 'done' && !lenis.isTouching && !lenis.isScrolling) {
        const { name, center } = getCenteredName()
        const label = name.querySelector<HTMLElement>('[data-name-label]')!.getBoundingClientRect()
        const offset = label.top + label.height / 2 - center
        if (Math.abs(offset) >= 1) {
          ignoreNextScroll = true
          lenis.scrollTo(lenis.scroll + offset, { immediate: true })
        }
      }
      scheduleSnap(16)
    }

    let resizeFrame = requestAnimationFrame(touchSelection ? onResize : clearSelection)
    const resizeObserver = new ResizeObserver(() => {
      bridge.viewportHeight = wrapper.clientHeight || window.innerHeight
      if (!touchSelection) {
        lenis.resize()
        lastScroll = lenis.scroll
        return
      }
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(onResize)
    })
    resizeObserver.observe(wrapper)
    if (touchSelection) {
      content.addEventListener('animationend', onIntroEnd)
    }

    wrapper.addEventListener('pointermove', updatePointer)
    wrapper.addEventListener('pointerdown', updatePointer)
    wrapper.addEventListener('pointerleave', onPointerLeave)
    wrapper.addEventListener('keydown', onKeyDown)
    wrapper.addEventListener('click', onNameClick)
    window.addEventListener('blur', onWindowBlur)

    return () => {
      cancelAnimationFrame(fallbackRaf)
      clearTimeout(snapTimer)
      cancelAnimationFrame(resizeFrame)
      resizeObserver.disconnect()
      content.removeEventListener('animationend', onIntroEnd)
      wrapper.removeEventListener('pointermove', updatePointer)
      wrapper.removeEventListener('pointerdown', updatePointer)
      wrapper.removeEventListener('pointerleave', onPointerLeave)
      wrapper.removeEventListener('keydown', onKeyDown)
      wrapper.removeEventListener('click', onNameClick)
      window.removeEventListener('blur', onWindowBlur)
      bridge.lenis = null
      lenis.destroy()
    }
  }, [reducedMotion, selectEntry, clearSelection, touchSelection])

  return (
    <main
      className={styles.main}
      data-touch={touchSelection}
      aria-label="Behind the Glass — an endless black-and-white list of names viewed from inside the glass while a hand on the other side scrolls it with its pointer finger."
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

      <p className={styles.description} id="behind-glass-description">
        {ENTRIES[selected].description}
      </p>

      <div
        ref={viewportRef}
        className={styles.viewport}
        tabIndex={0}
        role="region"
        aria-label={
          touchSelection
            ? 'Endless names. Scroll to see the hand push the glass.'
            : 'Endless names. Scroll or use the arrow keys to see the hand push the glass.'
        }
      >
        <div ref={contentRef} data-intro="pending">
          <ul className={styles.list}>
            {ENTRIES.map((entry, index) => (
              <li key={entry.name} className={styles.row}>
                <button
                  type="button"
                  className={styles.name}
                  data-entry-index={index}
                  data-active={activeVisible && selected === index}
                  aria-label={entry.name}
                  aria-describedby={`behind-glass-description-${index}`}
                  onPointerEnter={() => {
                    if (!touchSelection) selectEntry(index)
                  }}
                  onPointerLeave={() => {
                    if (!touchSelection) clearSelection()
                  }}
                  onFocus={() => {
                    if (!touchSelection) selectEntry(index)
                  }}
                  onBlur={() => {
                    if (!touchSelection) clearSelection()
                  }}
                  onClick={() => {
                    if (!touchSelection) selectEntry(index)
                  }}
                >
                  <span className={styles.label}>
                    <span className={styles.title} data-name-label>
                      <span
                        className={styles.introText}
                        style={{ animationDelay: `${index * 30}ms` }}
                      >
                        {entry.name}
                      </span>
                    </span>
                    <span
                      className={styles.rowDescription}
                      id={`behind-glass-description-${index}`}
                    >
                      {entry.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {/* Exactly one viewport of duplicate content makes Lenis's scroll
              limit equal one list height, so both ends meet without a seam.
              Only the original list participates in keyboard navigation. */}
          <div className={styles.loopTail} aria-hidden="true">
            <div className={styles.list}>
              {ENTRIES.map((entry, index) => (
                <div key={entry.name} className={styles.row}>
                  <div
                    className={styles.name}
                    data-entry-index={index}
                    data-active={activeVisible && selected === index}
                    onPointerEnter={() => {
                      if (!touchSelection) selectEntry(index)
                    }}
                    onPointerLeave={() => {
                      if (!touchSelection) clearSelection()
                    }}
                    onPointerDown={() => {
                      if (!touchSelection) selectEntry(index)
                    }}
                  >
                    <span className={styles.label}>
                      <span className={styles.title} data-name-label>
                        <span
                          className={styles.introText}
                          style={{ animationDelay: `${index * 30}ms` }}
                        >
                          {entry.name}
                        </span>
                      </span>
                      <span className={styles.rowDescription}>{entry.description}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {touchSelection ? (
        <button
          ref={selectButtonRef}
          className={styles.selectButton}
          type="button"
          disabled
          data-visible={activeVisible}
          data-settled="false"
          aria-label={`Select ${ENTRIES[selected].name}`}
        >
          <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      ) : null}

      <p className={styles.hint}>Scroll endlessly ↕</p>
    </main>
  )
}
