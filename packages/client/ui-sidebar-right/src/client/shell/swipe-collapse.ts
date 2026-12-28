/**
 * Right-swipe to collapse the right sidebar, for touch readers only.
 *
 * On a phone the right sidebar presents fullscreen and slides in from the end
 * edge; a reader may drag it back out along the same edge to collapse it. The
 * drag must begin near the start edge, so a right swipe in the middle of the
 * panel belongs to its content and does not drag the panel. The gesture follows
 * the finger while it is horizontal and right-dominant, springs back below the
 * threshold, and collapses the panel above it. A mouse never produces these
 * events, so a desktop reader is untouched.
 *
 * The handlers attach as native non-passive listeners rather than React props:
 * iOS Safari stops delivering touchmove once it decides the gesture is a
 * scroll, and only a non-passive listener can preventDefault to keep the drag.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

/** Horizontal pixels a right swipe must travel to collapse the panel. */
const CLOSE_THRESHOLD_PX = 80

/** How much further horizontal than vertical the drag must stay to count. */
const DOMINANCE = 1.2

/** How close to the start edge a touch must begin to arm the gesture. */
const EDGE_START_PX = 30

/** Milliseconds the exit slide plays before the panel collapses. */
const EXIT_MS = 200

/**
 * Whether the primary pointer is coarse, i.e. the device is driven by touch.
 * A desktop reader with a mouse answers false and never arms the gesture.
 * @returns true while `(pointer: coarse)` matches.
 */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false)
  useEffect(() => {
    // The client test runtime may not expose matchMedia; answer false there.
    if (typeof window.matchMedia !== 'function') return
    const list = window.matchMedia('(pointer: coarse)')
    const sync = (): void => { setCoarse(list.matches) }
    sync()
    list.addEventListener('change', sync)
    return () => { list.removeEventListener('change', sync) }
  }, [])
  return coarse
}

/** The four native touch handlers of the swipe gesture. */
export interface SwipeCollapseHandlers {
  readonly onTouchStart: (event: TouchEvent) => void
  readonly onTouchMove: (event: TouchEvent) => void
  readonly onTouchEnd: (event: TouchEvent) => void
  readonly onTouchCancel: (event: TouchEvent) => void
}

/**
 * Create the swipe handlers that drag the panel right and collapse it past the
 * threshold. Attach them with {@link useSwipeCollapseListeners}.
 * @param onCollapse - collapses the panel once the exit slide ends.
 * @returns the handlers for the panel element.
 */
export function useSwipeCollapse(onCollapse: () => void): SwipeCollapseHandlers {
  const startX = useRef(0)
  const startY = useRef(0)
  const dragging = useRef(false)
  const node = useRef<HTMLElement | null>(null)

  // Return the panel to rest without collapsing: a cancelled or aborted drag
  // leaves the panel where it was, never mid-exit.
  const springBack = useCallback((): void => {
    if (dragging.current && node.current !== null) {
      node.current.style.transition = `transform ${EXIT_MS}ms ease`
      node.current.style.transform = 'translateX(0)'
    }
    dragging.current = false
    node.current = null
  }, [])

  const onTouchStart = useCallback((event: TouchEvent): void => {
    // One finger only; a second finger cancels any drag in flight.
    const start = event.touches[0]
    if (event.touches.length !== 1 || start === undefined) {
      if (dragging.current && node.current !== null) {
        node.current.style.transition = `transform ${EXIT_MS}ms ease`
        node.current.style.transform = 'translateX(0)'
      }
      dragging.current = false
      node.current = null
      return
    }
    // Only a drag that begins near the start edge arms the gesture: a right
    // swipe in the middle of the panel belongs to its content, not to the
    // panel itself, and must not drag it off the edge.
    const el = event.currentTarget as HTMLElement
    if (start.clientX - el.getBoundingClientRect().left > EDGE_START_PX) {
      dragging.current = false
      node.current = null
      return
    }
    startX.current = start.clientX
    startY.current = start.clientY
    node.current = el
    // The drag moves the panel itself, so the entrance and exit animations
    // must not fight the inline transform.
    node.current.style.transition = 'none'
    dragging.current = true
  }, [springBack])

  const onTouchMove = useCallback((event: TouchEvent): void => {
    if (!dragging.current || node.current === null) return
    const move = event.touches[0]
    if (move === undefined) return
    const dx = move.clientX - startX.current
    const dy = move.clientY - startY.current
    // Only a rightward drag that stays horizontal follows the finger; a
    // vertical drag keeps scrolling the panel content.
    if (dx > 0 && dx > Math.abs(dy) * DOMINANCE) {
      // iOS Safari stops delivering touchmove once it decides the gesture is
      // a scroll; claiming the move keeps the drag in the page.
      event.preventDefault()
      node.current.style.transform = `translateX(${dx}px)`
    }
  }, [])

  const onTouchEnd = useCallback((event: TouchEvent): void => {
    if (!dragging.current) return
    dragging.current = false
    const el = node.current
    node.current = null
    if (el === null) return
    const end = event.changedTouches[0]
    if (end === undefined) return
    const dx = end.clientX - startX.current
    const dy = end.clientY - startY.current
    if (dx > CLOSE_THRESHOLD_PX && dx > Math.abs(dy) * DOMINANCE) {
      // Carry the panel off the edge, then collapse once the slide ends.
      el.style.transition = `transform ${EXIT_MS}ms ease`
      el.style.transform = 'translateX(100%)'
      window.setTimeout(onCollapse, EXIT_MS)
    } else {
      // Below the threshold: spring back to rest.
      el.style.transition = `transform ${EXIT_MS}ms ease`
      el.style.transform = 'translateX(0)'
    }
  }, [onCollapse])

  const onTouchCancel = useCallback((): void => { springBack() }, [springBack])

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel }
}

/**
 * Attach the swipe handlers as non-passive native listeners while the panel is
 * open on a coarse pointer. React's delegated touch listeners are passive, so
 * they cannot preventDefault; these can.
 * @param panel - ref of the panel element; the listeners bind while it shows.
 * @param swipe - the handlers from {@link useSwipeCollapse}.
 * @param enabled - whether the panel shows fullscreen on a coarse pointer.
 */
export function useSwipeCollapseListeners(
  panel: { readonly current: HTMLElement | null },
  swipe: SwipeCollapseHandlers,
  enabled: boolean,
): void {
  useEffect(() => {
    const el = panel.current
    if (el === null || !enabled) return
    el.addEventListener('touchstart', swipe.onTouchStart, { passive: true })
    el.addEventListener('touchmove', swipe.onTouchMove, { passive: false })
    el.addEventListener('touchend', swipe.onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', swipe.onTouchCancel, { passive: true })
    return () => {
      el.removeEventListener('touchstart', swipe.onTouchStart)
      el.removeEventListener('touchmove', swipe.onTouchMove)
      el.removeEventListener('touchend', swipe.onTouchEnd)
      el.removeEventListener('touchcancel', swipe.onTouchCancel)
    }
  }, [panel, swipe, enabled])
}
