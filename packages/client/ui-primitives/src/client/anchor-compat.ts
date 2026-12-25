/**
 * iOS anchor-positioning compatibility layer — ONE file, merge-friendly.
 *
 * CSS Anchor Positioning (anchor(), position-anchor, position-area,
 * position-try-fallbacks) is only fully supported from Safari 27. On older iOS
 * the anchor() functions inside Menu.module.css are invalid, so the portal
 * popup's `top`/`left` declarations are dropped and the popup falls back to the
 * valid `bottom: 12px; right: 12px`, sticking to the screen bottom instead of
 * its trigger.
 *
 * This module detects that situation and supplies JS positioning built on
 * getBoundingClientRect(). Keeping every compatibility decision and fallback
 * here means pulling official updates later can be merged by re-applying only
 * this file plus the small hook-up in Menu.tsx / MenuSurface.tsx.
 */

/** Whether the current browser supports CSS Anchor Positioning. */
export function anchorSupportAvailable(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
    && CSS.supports('top: anchor(bottom)')
    && CSS.supports('position-area: block-end')
}

/** Whether the current device is an iOS device (iPhone/iPad/iPod or iPad desktop mode). */
export function isIOSDevice(): boolean {
  const { userAgent, platform, maxTouchPoints } = navigator
  return /iPhone|iPad|iPod/i.test(userAgent)
    || (platform === 'MacIntel' && maxTouchPoints > 1)
}

/** Whether portaled popups need the JS positioning fallback (iOS without anchor support). */
export function needsAnchorFallback(): boolean {
  if (!isIOSDevice()) return false
  return !anchorSupportAvailable()
}

/** Placement request for a portaled popup. */
export interface PopupPlacement {
  /** Open below (`bottom`, default), above (`top`), or beside (`right`) the anchor. */
  side: 'top' | 'bottom' | 'right'
  /** Align the popup's left (`start`, default) or right (`end`) edge to the anchor. */
  align: 'start' | 'end'
}

const GAP = 4
const MARGIN = 12

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Position one portaled popup against its anchor using JS geometry.
 * Mirrors the CSS fallbacks: prefer the requested side, flip when it does not
 * fit, then clamp into the visual viewport.
 */
export function placePopup(popup: HTMLElement, anchor: HTMLElement, placement: PopupPlacement): void {
  const anchorRect = anchor.getBoundingClientRect()
  const viewport = window.visualViewport
  const viewWidth = viewport?.width ?? window.innerWidth
  const viewHeight = viewport?.height ?? window.innerHeight
  const popupWidth = popup.offsetWidth
  const popupHeight = popup.offsetHeight

  popup.style.position = 'fixed'
  popup.style.bottom = 'auto'
  popup.style.right = 'auto'

  if (placement.side === 'right') {
    // Beside the anchor, top edges aligned (mirrors [data-anchor-side='right']).
    const top = clamp(anchorRect.top, MARGIN, Math.max(MARGIN, viewHeight - MARGIN - popupHeight))
    popup.style.top = `${top}px`
    const rightLeft = anchorRect.right + GAP
    const leftLeft = anchorRect.left - GAP - popupWidth
    const fitsRight = rightLeft + popupWidth <= viewWidth - MARGIN
    const fitsLeft = leftLeft >= MARGIN
    let left: number
    if (fitsRight) left = rightLeft
    else if (fitsLeft) left = leftLeft
    else left = clamp(anchorRect.left, MARGIN, Math.max(MARGIN, viewWidth - MARGIN - popupWidth))
    popup.style.left = `${left}px`
    return
  }

  const belowTop = anchorRect.bottom + GAP
  const aboveTop = anchorRect.top - GAP - popupHeight
  const fitsBelow = belowTop + popupHeight <= viewHeight - MARGIN
  const fitsAbove = aboveTop >= MARGIN

  let top: number
  if (placement.side === 'bottom') {
    top = fitsBelow ? belowTop : (fitsAbove ? aboveTop : MARGIN)
  } else {
    top = fitsAbove ? aboveTop : (fitsBelow ? belowTop : MARGIN)
  }
  popup.style.top = `${clamp(top, MARGIN, Math.max(MARGIN, viewHeight - MARGIN - popupHeight))}px`

  const left = placement.align === 'end' ? anchorRect.right - popupWidth : anchorRect.left
  popup.style.left = `${clamp(left, MARGIN, Math.max(MARGIN, viewWidth - MARGIN - popupWidth))}px`
}

/**
 * Keep one portaled popup anchored while its menu is open. Re-places the popup
 * on scroll, resize, and visual-viewport changes. Returns a cleanup function.
 */
export function anchorPopup(popup: HTMLElement, anchor: HTMLElement, placement: PopupPlacement): () => void {
  let frame = 0
  const place = (): void => { placePopup(popup, anchor, placement) }
  const schedule = (): void => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(place)
  }
  place()
  window.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('scroll', schedule)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule, true)
    window.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('scroll', schedule)
  }
}
