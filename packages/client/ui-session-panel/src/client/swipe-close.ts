/**
 * Right-swipe to close the overlay Session panel, for touch readers only.
 * The panel slides in from the end edge; a reader may drag it back out along
 * the same edge. The gesture follows the finger while it is horizontal and
 * right-dominant, springs back below the threshold, and slides the panel off
 * the edge above it. A mouse never produces these events, so a desktop reader
 * is untouched.
 *
 * The handlers attach as native non-passive listeners rather than React props:
 * iOS Safari stops delivering touchmove once it decides the gesture is a
 * scroll, and only a non-passive listener can preventDefault to keep the drag.
 */
import { useCallback, useEffect, useRef } from 'react'

/** Horizontal pixels a right swipe must travel to close the panel. */
const CLOSE_THRESHOLD_PX = 80

/** How much further horizontal than vertical the drag must stay to count. */
const DOMINANCE = 1.2

/** Milliseconds the exit slide plays before the panel unmounts. */
const EXIT_MS = 200

/** The four native touch handlers of the swipe gesture. */
export interface SwipeHandlers {
  readonly onTouchStart: (event: TouchEvent) => void
  readonly onTouchMove: (event: TouchEvent) => void
  readonly onTouchEnd: (event: TouchEvent) => void
  readonly onTouchCancel: (event: TouchEvent) => void
}

/**
 * Create the swipe handlers that drag the panel right and close it past the
 * threshold. Attach them with {@link useSwipeListeners}, whose non-passive
 * listeners keep iOS Safari from cancelling the drag.
 * @param onClose - closes the overlay once the exit slide ends.
 * @returns the handlers.
 */
export function useSwipeClose(onClose: () => void): SwipeHandlers {
  const startX = useRef(0)
  const startY = useRef(0)
  const dragging = useRef(false)
  const node = useRef<HTMLElement | null>(null)

  // Return the panel to rest without closing: a cancelled or aborted drag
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
      springBack()
      return
    }
    startX.current = start.clientX
    startY.current = start.clientY
    node.current = event.currentTarget as HTMLElement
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
      // Mark the close so the exit animation does not snap the panel back;
      // the inline slide below carries it off the edge.
      el.dataset.swipeClosing = ''
      el.style.transition = `transform ${EXIT_MS}ms ease`
      el.style.transform = 'translateX(100%)'
      window.setTimeout(onClose, EXIT_MS)
    } else {
      // Below the threshold: spring back to rest.
      el.style.transition = `transform ${EXIT_MS}ms ease`
      el.style.transform = 'translateX(0)'
    }
  }, [onClose])

  const onTouchCancel = useCallback((): void => { springBack() }, [springBack])

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel }
}

/**
 * Attach the swipe handlers as non-passive native listeners while the panel
 * mounts as a touch overlay. React's delegated touch listeners are passive,
 * so they cannot preventDefault; these can.
 * @param panel - ref of the panel element; the listeners bind while it shows.
 * @param swipe - the handlers from {@link useSwipeClose}.
 * @param enabled - whether the panel shows as a coarse-pointer overlay.
 */
export function useSwipeListeners(
  panel: { readonly current: HTMLElement | null },
  swipe: SwipeHandlers,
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