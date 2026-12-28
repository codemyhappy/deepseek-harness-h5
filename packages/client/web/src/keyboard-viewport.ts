/**
 * iOS keyboard viewport repair.
 *
 * Safari can keep the page laid out for the open soft keyboard after an
 * input method dismisses it (its own "hide keyboard" button), leaving the
 * percentage-sized shell short and a blank band at the bottom until the next
 * interaction. When the visual viewport grows back past the dismissal jump,
 * nudge WebKit to recompute the page geometry: re-parse the viewport meta,
 * re-clamp the page scroll, and force a reflow. A mouse-driven desktop never
 * reaches the dismissal branch, so nothing changes there.
 * @module @deepseek-ai/dsh-client-web/src/keyboard-viewport
 */

/** Visual-viewport growth, in pixels, that reads as a keyboard dismissal. */
const DISMISSAL_JUMP_PX = 120

/** Whether the browser runs on an iOS device (iPhone, iPod touch, iPad). */
function isIOS(): boolean {
  return /iP(hone|od|ad)/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

/**
 * Install the dismissal repair on the visual viewport and the window resize.
 * The repair alternates a trailing space on the viewport meta so WebKit
 * re-parses it and recomputes the layout viewport, re-clamps the page scroll,
 * and forces a reflow; each step alone is harmless when the page was fine.
 * @returns removes the listeners.
 */
export function installKeyboardViewportRepair(): () => void {
  if (!isIOS()) return () => {}
  const viewport = window.visualViewport
  let lastHeight = viewport?.height ?? window.innerHeight
  let scheduled = false
  let trailing = false
  const repair = (): void => {
    scheduled = false
    const meta = document.querySelector('meta[name="viewport"]')
    if (meta !== null) {
      const base = (meta.getAttribute('content') ?? '').trim()
      trailing = !trailing
      meta.setAttribute('content', trailing ? `${base} ` : base)
    }
    window.scrollTo(window.scrollX, window.scrollY)
    void document.body.offsetHeight
  }
  const schedule = (): void => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(repair)
  }
  const onResize = (): void => {
    const height = viewport?.height ?? window.innerHeight
    if (height - lastHeight > DISMISSAL_JUMP_PX) schedule()
    lastHeight = height
  }
  viewport?.addEventListener('resize', onResize)
  window.addEventListener('resize', onResize)
  return () => {
    viewport?.removeEventListener('resize', onResize)
    window.removeEventListener('resize', onResize)
  }
}