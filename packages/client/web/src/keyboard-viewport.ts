/**
 * iOS keyboard viewport repair, with an opt-in diagnostics bar.
 *
 * Safari can keep the page laid out for the open soft keyboard after an
 * input method dismisses it, leaving the percentage-sized shell short and a
 * blank band at the bottom until the next interaction. The repair watches for
 * the dismissal and, when the layout viewport is still keyboard-sized while
 * nothing editable holds focus, forces WebKit to recompute the page geometry.
 * With `?kbd=1` in the URL a fixed bar shows the live viewport numbers so a
 * remote reader can report what the engine actually did.
 * @module @deepseek-ai/dsh-client-web/src/keyboard-viewport
 */

/** Fraction of the screen height below which a keyboard-free page is stale. */
const STALE_FRACTION = 0.72

/** How many milliseconds after a blur the staleness check runs. */
const CHECK_DELAY_MS = 350

/** How many checks to run before giving up on a dismissal. */
const CHECK_TRIES = 8

/** Whether the browser runs on an iOS device (iPhone, iPod touch, iPad). */
function isIOS(): boolean {
  return /iP(hone|od|ad)/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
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
  const diagnose = window.location.search.includes('kbd=1')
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
  const stale = (): boolean =>
    window.innerHeight < window.screen.height * STALE_FRACTION && !editing()
  // After any blur, poll: the dismissal may leave the layout viewport
  // keyboard-sized; when it does, force a geometry recomputation.
  const pollAfterBlur = (): void => {
    let tries = CHECK_TRIES
    const step = (): void => {
      if (!stale()) return
      repair(`poll${String(CHECK_TRIES - tries)}`)
      tries -= 1
      if (tries > 0) window.setTimeout(step, CHECK_DELAY_MS)
    }
    window.setTimeout(step, CHECK_DELAY_MS)
  }
  const onFocusOut = (): void => {
    if (editing()) return
    pollAfterBlur()
  }
  const onResize = (): void => {
    const vv = window.visualViewport
    if (vv !== null && vv !== undefined && !editing() && stale()) {
      repair('resize')
    }
  }
  document.addEventListener('focusout', onFocusOut)
  window.addEventListener('resize', onResize)
  window.visualViewport?.addEventListener('resize', onResize)
  return () => {
    document.removeEventListener('focusout', onFocusOut)
    window.removeEventListener('resize', onResize)
    window.visualViewport?.removeEventListener('resize', onResize)
    bar?.remove()
  }
}
