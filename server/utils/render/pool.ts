// Lifecycle of the one shared headless browser: launch, hand out, close when idle. Pure (the launcher is injected), so
// it is tested without a Chromium; browser.ts supplies the real one.
//
//  - one launch at a time: concurrent callers share it, and only the launch itself ever sets the current browser, so
//    a caller that waited on a dead browser cannot overwrite a newer one
//  - `use` is a strict one-at-a-time FIFO lane, process wide: a board is one page, so memory stays at one page
//  - the browser closes `idleMs` after the LAST use ended, never while one runs or waits
//  - a failed launch is not retried for `retryMs`, so a broken install does not slow every request

export interface PoolBrowser { isConnected(): boolean, close(): Promise<unknown>, on?(event: 'disconnected', cb: () => void): unknown }

export interface PoolOptions<B extends PoolBrowser> {
  /** Starts a browser; null (or a throw) is a failed launch. */
  launch: () => Promise<B | null>
  idleMs: number
  retryMs?: number
  /** A cheap answer for `available()` that needs no browser (switch on, an executable exists); without it a browser is started to find out. */
  canLaunch?: () => boolean
}

export function createBrowserPool<B extends PoolBrowser>(o: PoolOptions<B>) {
  const retryMs = o.retryMs ?? 60_000
  let cur: B | null = null
  let launching: Promise<B | null> | null = null
  let failedAt = -Infinity
  let lane: Promise<unknown> = Promise.resolve()
  let pending = 0 // uses running or waiting
  let idle: ReturnType<typeof setTimeout> | null = null

  const disarm = () => { if (idle) { clearTimeout(idle); idle = null } }
  function arm() {
    disarm()
    if (pending > 0 || !cur) return
    idle = setTimeout(() => {
      idle = null
      if (pending > 0) return
      const b = cur; cur = null
      b?.close().catch(() => {})
    }, o.idleMs)
    idle.unref?.()
  }

  function get(): Promise<B | null> {
    if (cur?.isConnected()) return Promise.resolve(cur)
    if (Date.now() - failedAt < retryMs) return Promise.resolve(null)
    launching ??= (async () => {
      try {
        const b = await o.launch()
        if (!b) { failedAt = Date.now(); return null }
        cur = b
        b.on?.('disconnected', () => { if (cur === b) cur = null })
        return b
      } catch { failedAt = Date.now(); return null }
    })().finally(() => { launching = null })
    return launching
  }

  return {
    /** Whether boards can be drawn. Starts a browser only when it cannot tell otherwise; one started here also ends in an idle close. */
    async available(): Promise<boolean> {
      if (cur?.isConnected()) return true
      if (Date.now() - failedAt < retryMs) return false
      if (o.canLaunch) return o.canLaunch()
      const b = await get()
      arm()
      return !!b
    },
    /** Runs `fn` alone with the browser, after every earlier `use`. null: there is no browser. A throwing `fn` rejects for its caller only. */
    use<T>(fn: (browser: B) => Promise<T>): Promise<T | null> {
      pending++; disarm()
      const run = lane.then(async () => { const b = await get(); return b ? fn(b) : null })
      lane = run.catch(() => {})
      return run.finally(() => { pending--; arm() })
    },
    /** A hung browser: forget it now, close it in the background. */
    discard(b: B) {
      if (cur === b) cur = null
      b.close().catch(() => {})
    },
  }
}
