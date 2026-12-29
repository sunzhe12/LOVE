import { location as device } from './deviceLocation'
import { native } from './location'
import type { Session } from './store'

export type Runner = 'off' | 'starting' | 'device' | 'foreground'
const interval = 120_000

// Exactly one clock owns a grant. Only an explicit user action may start
// a native service. Reloads can reattach to one that is already running.
export class AutoUpdates {
  private version = ''
  private generation = 0
  private due = 0
  private timer = 0
  private nextCheck = 0
  private runner: Runner = 'off'
  constructor(
    private report: (state: Runner) => void,
    private update: () => Promise<void>,
    private revoke: (version: string) => void,
  ) {}
  private set(runner: Runner) {
    this.runner = runner
    this.report(runner)
  }
  private inspecting = ''
  inspectOrphan(version: string) {
    // The WebView may have lost sessionStorage while a previous service
    // was stopping. Only inspect/stop it, never recreate local consent.
    if (!native || this.inspecting === version) return
    this.inspecting = version
    void device
      .autoStatus({ version })
      .then((status) => {
        if (this.inspecting !== version || this.version) return
        if (status.stopped) this.revoke(version)
        else if (status.running) void device.stopAuto({ version }).catch(() => {})
      })
      .catch(() => {
        if (this.inspecting === version) this.inspecting = ''
      })
  }
  end(stopService = true, fallback?: string) {
    if (!this.version && !fallback && stopService) return
    this.inspecting = ''
    this.generation++
    clearTimeout(this.timer)
    const version = this.version || fallback
    this.version = ''
    this.due = 0
    if (native && version && stopService) void device.stopAuto({ version }).catch(() => {})
    if (this.runner !== 'off') this.set('off')
  }
  async begin(
    session: Session,
    version: string,
    remainingMs: number,
    address: boolean,
    age: number,
    explicit: boolean,
  ) {
    if (this.version === version) return
    this.end()
    this.inspecting = ''
    this.version = version
    const id = this.generation
    this.set('starting')
    if (native) {
      try {
        if (explicit) {
          await device.startAuto({
            base: session.base,
            token: session.token,
            version,
            remainingMs,
            address,
          })
          if (id !== this.generation) {
            if (version !== this.version) void device.stopAuto({ version }).catch(() => {})
            return
          }
          this.nextCheck = Date.now() + 10_000
          this.set('device')
          return
        }
        const status = await device.autoStatus({ version })
        if (id !== this.generation) return
        if (status.stopped) return this.revoke(this.version)
        if (status.running) {
          this.set('device')
          return
        }
      } catch (error) {
        if (id !== this.generation) return
        const code = (error as { code?: string })?.code
        if (code === 'denied' || code === 'cancelled') return this.revoke(this.version)
        // A denied notification permission or absent native service still
        // permits foreground updates with the user's existing consent.
      }
    }
    if (id !== this.generation) return
    this.set('foreground')
    this.due = Date.now() + Math.max(0, interval - age)
    this.wake()
  }
  sent() {
    if (this.runner !== 'foreground') return
    this.due = Date.now() + interval
    this.wake()
  }
  wake = () => {
    clearTimeout(this.timer)
    if (!this.version || document.hidden || !navigator.onLine) return
    if (this.runner === 'device') {
      if (Date.now() >= this.nextCheck) void this.inspect()
      return
    }
    if (this.runner === 'foreground')
      this.timer = window.setTimeout(this.run, Math.max(0, this.due - Date.now()))
  }
  private async inspect() {
    const id = this.generation
    this.nextCheck = Date.now() + 10_000
    try {
      const status = await device.autoStatus({ version: this.version })
      if (id !== this.generation) return
      if (status.stopped) return this.revoke(this.version)
      if (!status.running) {
        this.set('foreground')
        this.sent()
      }
    } catch {
      /* Never start a competing timer on a failed status read. */
    }
  }
  private run = async () => {
    if (document.hidden || !navigator.onLine || !this.version || this.runner !== 'foreground') return
    const id = this.generation
    this.due = Date.now() + interval
    try {
      await this.update()
    } finally {
      if (id === this.generation) this.wake()
    }
  }
}
