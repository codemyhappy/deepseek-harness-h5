/**
 * iOS keyboard viewport repair, with an opt-in diagnostics bar.
 *
 * Safari can keep the page laid out for the open soft keyboard after an
 * input method dismisses it, leaving the percentage-sized shell short and a
 * blank band at the bottom until the next interaction. The repair watches for
 * the dismissal and, when the layout viewport is still keyboard-sized while
 * nothing editable holds focus, forces WebKit to recompute the page geometry.
 * An installed home-screen app (standalone) delivers the dismissal down a
 * different path — the focusout may never fire — so the repair also polls from
 * the moment an editable control takes focus, and it treats a restored visual
 * viewport as the dismissal signal even when the editor keeps focus. A fixed
 * bar shows the live viewport numbers so a remote reader can report what the
 * engine actually did: it appears automatically in the installed home-screen
 * app (which cannot carry a query parameter) and on opt-in `?kbd=1` elsewhere.
 * @module @deepseek-ai/dsh-client-web/src/keyboard-viewport
 */

/** Fraction of the screen height below which a keyboard-free page is stale. */
const STALE_FRACTION = 0.72

/** How many milliseconds after a blur the staleness check runs. */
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
 * Install the dismissal repair and the optional diagnostics bar.
 * @returns removes the listeners and the bar.
 */
export function installKeyboardViewportRepair(): () => void {
  if (!isIOS()) return () => {}
  // An installed home-screen app cannot carry a query parameter, so the
  // diagnostics bar shows itself there automatically; a Safari reader opts in
  // with `?kbd=1`.
  const diagnose = window.location.search.includes('kbd=1') || isStandalone()
  let bar: HTMLDivElement | null = null
  let lastRepair = 'none'
  const render = (): void => {
    if (bar === null) return
    const vv = window.visualViewport
    bar.textContent = [
      `inner ${String(Math.round(window.innerHeight))}`,
      `vv ${String(vv === null || vv === undefined ? -1 : Math.round(vv.height))}`,
      `vvo ${String(vv === null || vv === undefined ? -1 : Math.round(vv.offsetTop))}`,
      `screen ${String(window.screen.height)}`,
      `doc ${String(document.documentElement.scrollHeight)}`,
      `edit ${editing() ? 'y' : 'n'}`,
      `sa ${isStandalone() ? 'y' : 'n'}`,
      `repair ${lastRepair}`,
    ].join(' · ')
  }
  if (diagnose) {
    bar = document.createElement('div')
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;'
      + 'padding:4px 8px;background:#111c;color:#8f8;font:11px/1.4 monospace;'
      + 'white-space:nowrap;overflow-x:auto;'
    document.body.append(bar)
    window.setInterval(render, 500)
    render()
  }
  const repair = (reason: string): void => {
    lastRepair = reason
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
    if (stale()) repair('poll')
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
    if (!editing() && stale()) repair('resize')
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
    bar?.remove()
  }
}
