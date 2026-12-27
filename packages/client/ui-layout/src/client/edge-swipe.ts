/**
 * Left-edge swipe to open the collapsed sidebar drawer, for touch readers only.
 *
 * On a phone the left sidebar is a drawer slid off the start edge; a reader may
 * drag in from that edge to pull it open. The gesture is claimed once a
 * right-dominant drag from near the edge passes the threshold, and the move is
 * preventDefault-ed so iOS does not read it as the back-swipe or a scroll. A
 * mouse never produces these events, so a desktop reader is untouched.
 *
 * The handlers attach as native non-passive listeners rather than React props:
 * iOS Safari stops delivering touchmove once it decides the gesture is a
 * scroll, and only a non-passive listener can preventDefault to keep the drag.
 */
import { useEffect } from 'react'

/** How close to the start edge a touch must begin to arm the gesture. */
const EDGE_START_PX = 30

/** Horizontal pixels a right drag must travel to open the drawer. */
const OPEN_THRESHOLD_PX = 60

/** How much further horizontal than vertical the drag must stay to count. */
const DOMINANCE = 1.2

/**
 * Attach a left-edge right-swipe listener that opens the drawer once the drag
 * passes the threshold. The listeners bind only while `enabled`.
 * @param target - ref of the element whose touches are observed (the frame).
 * @param enabled - whether the drawer is collapsed on a touch device.
 * @param onOpen - opens the drawer.
 */
export function useLeftEdgeSwipe(
  target: { readonly current: HTMLElement | null },
  enabled: boolean,
  onOpen: () => void,
): void {
  useEffect(() => {
    const el = target.current
    if (el === null || !enabled) return
    let startX = 0
    let startY = 0
    let armed = false
    const onStart = (event: TouchEvent): void => {
      const start = event.touches[0]
      armed = event.touches.length === 1 && start !== undefined && start.clientX <= EDGE_START_PX
      if (armed && start !== undefined) { startX = start.clientX; startY = start.clientY }
    }
    const onMove = (event: TouchEvent): void => {
      if (!armed) return
      const move = event.touches[0]
      if (move === undefined) return
      const dx = move.clientX - startX
      const dy = move.clientY - startY
      if (dx > 0 && dx > Math.abs(dy) * DOMINANCE) {
        // Claim the move so iOS does not treat the drag as a back-swipe.
        event.preventDefault()
        if (dx >= OPEN_THRESHOLD_PX) { armed = false; onOpen() }
      }
    }
    const onEnd = (): void => { armed = false }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: true })
    el.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [target, enabled, onOpen])
}