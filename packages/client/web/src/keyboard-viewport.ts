/**
 * iOS keyboard viewport repair.
 *
 * Safari can keep the page laid out for the open soft keyboard after an
 * input method dismisses it, leaving the percentage-sized shell short and a
 * blank band at the bottom until the next interaction. The repair watches for
 * the dismissal and, when the layout viewport is still keyboard-sized while
 * nothing editable holds focus, forces WebKit to recompute the page geometry.
 * An installed home-screen app (standalone) delivers the dismissal down a
 * different path — the focusout may never fire — so the repair also polls from
 * the moment an editable control takes focus, and it treats a restored visual
 * viewport as the dismissal signal even when the editor keeps focus. When the
 * engine restores the numbers but leaves the shell unpainted, a settled
 * repaint on the first frame after the dismissal catches it up.
 * @module @deepseek-ai/dsh-client-web/src/keyboard-viewport
 */

/** Fraction of the screen height below which a keyboard-free page is stale. */
const STALE_FRACTION = 0.72

/** How many milliseconds between staleness checks. */
const CHECK_DELAY_MS = 350

/** Whether the browser runs on an iOS device (iPhone, iPod touch, iPad). */
function isIOS(): boolean {
  return /iP(hone|od|ad)/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

/**
 * Whether the page runs as an installed home-screen web app (standalone).
 * iOS delivers soft-keyboard events down a different path there than in the
 * Safari tab: the dismissal may not fire focusout and the visual viewport can
 * report stale numbers, so the repair needs its own triggers.
 * @returns true in standalone display mode.
 */
function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}

/** Whether the active element is an editable text control. */
function editing(): boolean {
  const el = document.activeElement
  if (el === null) return false
  const tag = el.tagName
  return tag === 'TEXTAREA' || tag === 'INPUT'
    || (el as HTMLElement).isContentEditable === true
}

/**
 * Install the dismissal repair.
 * @returns removes the listeners.
 */
export function installKeyboardViewportRepair(): () => void {
  if (!isIOS()) return () => {}
  // Force WebKit to re-parse the viewport meta, re-clamp the scroll, and run a
  // reflow; each step alone is harmless when the page was already fine.
  const repair = (): void => {
    const meta = document.querySelector('meta[name="viewport"]')
    if (meta !== null) {
      const base = (meta.getAttribute('content') ?? '').trim()
      meta.setAttribute('content', `${base} `)
    }
    window.scrollTo(window.scrollX, window.scrollY)
    void document.body.offsetHeight
  }
  // A standalone app has no browser toolbar, so a dismissed keyboard restores
  // the visual viewport to nearly the full screen; a Safari tab leaves room for
  // the toolbar. Each mode gets its own "grew back" threshold.
  const grownBackFraction = isStandalone() ? 0.9 : 0.8
  // The layout viewport is keyboard-sized while the visual viewport has grown
  // back: the engine dismissed the keyboard without recomputing the page. This
  // holds even when the editor keeps focus, which the blur-gated check misses.
  const viewportGrewBack = (): boolean => {
    const vv = window.visualViewport
    return vv !== null && vv !== undefined
      && vv.height > window.screen.height * grownBackFraction
      && window.innerHeight < window.screen.height * STALE_FRACTION
  }
  const stale = (): boolean =>
    viewportGrewBack() || (window.innerHeight < window.screen.height * STALE_FRACTION && !editing())
  // The engine can restore the viewport numbers yet leave the percentage-sized
  // shell unpainted (the blank band), especially when the editor keeps focus
  // after the dismissal so no blur-gated check runs. Once the keyboard has been
  // seen open and then closes, catch the repaint up on the first frame so the
  // page grows back with the keyboard's slide-away animation, with two early
  // follow-ups in case one reflow lags.
  let keyboardWasOpen = false
  let settledScheduled = false
  const settledRepaint = (): void => {
    settledScheduled = true
    window.requestAnimationFrame(repair)
    for (const delay of [120, 300]) {
      window.setTimeout(repair, delay)
    }
  }
  const noteKeyboardCycle = (): void => {
    if (window.innerHeight < window.screen.height * STALE_FRACTION) {
      keyboardWasOpen = true
      settledScheduled = false
      return
    }
    if (keyboardWasOpen && !settledScheduled) settledRepaint()
    keyboardWasOpen = false
  }
  // Poll on a fixed cadence once a keyboard may have been shown. iOS standalone
  // can dismiss the keyboard without firing focusout, so a blur-triggered poll
  // alone never wakes; an editing-triggered poll catches the dismissal either way.
  let pollTimer: number | undefined
  const stopPoll = (): void => {
    if (pollTimer !== undefined) window.clearTimeout(pollTimer)
    pollTimer = undefined
  }
  const pollLoop = (): void => {
    pollTimer = undefined
    noteKeyboardCycle()
    if (stale()) repair()
    // Keep polling while an editable holds focus or the page still reads stale;
    // once clean and unedited, the keyboard cycle is over and the poll stops.
    if (editing() || stale()) pollTimer = window.setTimeout(pollLoop, CHECK_DELAY_MS)
  }
  const ensurePoll = (): void => {
    if (pollTimer === undefined) pollLoop()
  }
  const onFocusIn = (): void => {
    if (editing()) ensurePoll()
  }
  const onFocusOut = (): void => {
    if (!editing()) ensurePoll()
  }
  const onResize = (): void => {
    noteKeyboardCycle()
    if (!editing() && stale()) repair()
  }
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
  window.addEventListener('resize', onResize)
  window.visualViewport?.addEventListener('resize', onResize)
  return () => {
    stopPoll()
    document.removeEventListener('focusin', onFocusIn)
    document.removeEventListener('focusout', onFocusOut)
    window.removeEventListener('resize', onResize)
    window.visualViewport?.removeEventListener('resize', onResize)
  }
}