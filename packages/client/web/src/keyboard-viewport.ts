/**
 * iOS keyboard viewport repair, with an accumulating timestamped log.
 *
 * Safari can keep the page laid out for the open soft keyboard after an
 * input method dismisses it, leaving the percentage-sized shell short and a
 * blank band at the bottom until the next interaction. The repair watches for
 * the dismissal and, when the layout viewport is still keyboard-sized while
 * nothing editable holds focus, forces WebKit to recompute the page geometry.
 * An installed home-screen app (standalone) delivers the dismissal down a
 * different path — the focusout may never fire — so the repair also polls from
 * the moment an editable control takes focus, and it treats a restored visual
 * viewport as the dismissal signal even when the editor keeps focus.
 *
 * The reader cannot screenshot the instant of dismissal, so diagnostics
 * accumulate a timestamped log instead: a sampler watches the viewport and
 * appends a line whenever the measured state changes, and every repair is
 * logged too. The log panel appears automatically in the installed home-screen
 * app (which cannot carry a query parameter) and on opt-in `?kbd=1` elsewhere.
 * @module @deepseek-ai/dsh-client-web/src/keyboard-viewport
 */

/** Fraction of the screen height below which a keyboard-free page is stale. */
const STALE_FRACTION = 0.72

/** How many milliseconds between staleness checks. */
const CHECK_DELAY_MS = 350

/** How many milliseconds between log samples. */
const SAMPLE_MS = 400

/** How many log lines the panel keeps. */
const MAX_LOG = 120

/** Local wall-clock time with milliseconds, for log timestamps. */
function clock(): string {
  const d = new Date()
  const pad = (n: number, width = 2): string => String(n).padStart(width, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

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

/** The viewport measurements a log line reports. */
interface Sample {
  readonly inner: number
  readonly vv: number
  readonly screen: number
  readonly doc: number
  readonly edit: boolean
}

/** Read the current viewport measurements. */
function readSample(): Sample {
  const vv = window.visualViewport
  return {
    inner: Math.round(window.innerHeight),
    vv: vv === null || vv === undefined ? -1 : Math.round(vv.height),
    screen: window.screen.height,
    doc: document.documentElement.scrollHeight,
    edit: editing(),
  }
}

/** Render a sample as a compact log fragment. */
function fmt(s: Sample): string {
  return `inner=${String(s.inner)} vv=${String(s.vv)} scr=${String(s.screen)} doc=${String(s.doc)} edit=${s.edit ? 'y' : 'n'}`
}

/** Round to a coarse bucket so pixel jitter does not spam the log. */
function bucket(n: number): number {
  return Math.round(n / 16) * 16
}

/**
 * Install the dismissal repair and the optional accumulating log panel.
 * @returns removes the listeners, the sampler, and the panel.
 */
export function installKeyboardViewportRepair(): () => void {
  if (!isIOS()) return () => {}
  // An installed home-screen app cannot carry a query parameter, so the log
  // shows itself there automatically; a Safari reader opts in with `?kbd=1`.
  const diagnose = window.location.search.includes('kbd=1') || isStandalone()

  // --- accumulating diagnostics log -------------------------------------
  let panel: HTMLDivElement | null = null
  let sampleTimer: number | undefined
  let lastSig = ''
  const push = (line: string): void => {
    if (panel === null) return
    const row = document.createElement('div')
    row.textContent = `${clock()} ${line}`
    panel.append(row)
    while (panel.childElementCount > MAX_LOG) panel.removeChild(panel.firstElementChild as HTMLElement)
    panel.scrollTop = panel.scrollHeight
  }
  // Append a line whenever the measured state changes, so the whole keyboard
  // open → dismiss → settle sequence is captured without timing a screenshot.
  const watch = (): void => {
    const s = readSample()
    const sig = `${s.edit ? 'e' : '-'}|${String(bucket(s.inner))}|${String(bucket(s.vv))}`
    if (sig !== lastSig) {
      lastSig = sig
      push(`chg ${fmt(s)}`)
    }
  }
  if (diagnose) {
    panel = document.createElement('div')
    panel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;'
      + 'max-height:30vh;overflow-y:auto;padding:6px 8px;background:#0d1117f2;color:#7ee2a8;'
      + 'font:11px/1.5 monospace;white-space:pre-wrap;'
    document.body.append(panel)
    push(`start sa=${isStandalone() ? 'y' : 'n'} screen=${String(window.screen.height)}`)
    sampleTimer = window.setInterval(watch, SAMPLE_MS)
    watch()
  }

  // --- viewport repair ---------------------------------------------------
  const repair = (reason: string): void => {
    const s = readSample()
    push(`fix ${reason} ${fmt(s)}`)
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
  // seen open and then closes, force a few reflows so the repaint catches up.
  let keyboardWasOpen = false
  let settledScheduled = false
  const settledRepaint = (): void => {
    settledScheduled = true
    // Catch the repaint up on the first frame after the dismissal so the page
    // grows back with the keyboard's slide-away animation instead of jumping a
    // beat later; two early follow-ups confirm it in case one reflow lags.
    window.requestAnimationFrame(() => repair('settled'))
    for (const delay of [120, 300]) {
      window.setTimeout(() => repair('settled'), delay)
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
    noteKeyboardCycle()
    if (!editing() && stale()) repair('resize')
  }
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
  window.addEventListener('resize', onResize)
  window.visualViewport?.addEventListener('resize', onResize)
  return () => {
    stopPoll()
    if (sampleTimer !== undefined) window.clearInterval(sampleTimer)
    document.removeEventListener('focusin', onFocusIn)
    document.removeEventListener('focusout', onFocusOut)
    window.removeEventListener('resize', onResize)
    window.visualViewport?.removeEventListener('resize', onResize)
    panel?.remove()
  }
}
