import { isTauri } from '../platform'

/** Label of the projection window. Mirrored by `OUTPUT_LABEL` in src-tauri/src/lib.rs. */
export const OUTPUT_WINDOW_LABEL = 'output'

/** Label of the Stage / Worship Leader confidence monitor window (`#/stage`). */
export const STAGE_WINDOW_LABEL = 'stage'

/** A display the operator can send the projection window to. */
export interface MonitorInfo {
  /** Stable within one session; used as the selection key. */
  id: string
  name: string
  /** Physical pixel dimensions, shown so the operator can tell displays apart. */
  width: number
  height: number
  isPrimary: boolean
}

/**
 * Owns the lifetime and placement of the projection and stage windows.
 *
 * Splitting this out from `ProjectionChannel` keeps two separate concerns
 * separate: the channel carries *what* to show, this carries *where* to show it.
 */
export interface OutputWindowController {
  listMonitors(): Promise<MonitorInfo[]>
  /** Opens the Audience window on the given monitor, or the best guess when omitted. */
  open(monitorId?: string): Promise<boolean>
  close(): Promise<void>
  /** Fires when the Audience window closes by any route, including the OS close button. */
  onClosed(handler: () => void): () => void
  /** Opens the Stage / Worship Leader window (`#/stage`) on the given monitor. */
  openStage(monitorId?: string): Promise<boolean>
  closeStage(): Promise<void>
  /** Fires when the Stage / WL window closes by any route, including the OS close button. */
  onStageClosed(handler: () => void): () => void
}

/**
 * Picks the display to project onto: the first non-primary monitor, falling
 * back to the only one available.
 *
 * This matches how a projector is almost always wired — the laptop panel stays
 * primary and the projector is the extended display.
 */
export function defaultMonitor(monitors: MonitorInfo[]): MonitorInfo | undefined {
  return monitors.find((m) => !m.isPrimary) ?? monitors[0]
}

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

/**
 * Development implementation: a real second browser window the operator drags
 * onto the projector and fullscreens with F11.
 *
 * Browsers cannot place a window on a chosen display without the Window
 * Management permission, so monitor selection is a no-op here and the UI hides
 * the picker outside Tauri.
 */
class BrowserPopupChannel {
  private handle: Window | null = null
  private closedHandlers = new Set<() => void>()
  private poll: number | null = null
  private readonly hash: string
  private readonly windowName: string

  constructor(hash: string, windowName: string) {
    this.hash = hash
    this.windowName = windowName
  }

  open(): boolean {
    const url = `${window.location.origin}${window.location.pathname}${this.hash}`
    const features = 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    this.handle = window.open(url, this.windowName, features)
    this.handle?.focus()

    // A browser window can be closed from its own titlebar, which gives no
    // event to the opener; polling is the only way to notice.
    if (this.handle) this.startPolling()
    return Boolean(this.handle)
  }

  close(): void {
    this.handle?.close()
    this.handle = null
    this.stopPolling()
    this.closedHandlers.forEach((h) => h())
  }

  onClosed(handler: () => void): () => void {
    this.closedHandlers.add(handler)
    return () => this.closedHandlers.delete(handler)
  }

  private startPolling() {
    this.stopPolling()
    this.poll = window.setInterval(() => {
      if (this.handle?.closed) {
        this.handle = null
        this.stopPolling()
        this.closedHandlers.forEach((h) => h())
      }
    }, 800)
  }

  private stopPolling() {
    if (this.poll != null) window.clearInterval(this.poll)
    this.poll = null
  }
}

/**
 * Development implementation: real browser popup windows the operator drags
 * onto the projector / stage display and fullscreens with F11.
 *
 * Browsers cannot place a window on a chosen display without the Window
 * Management permission, so monitor selection is a no-op here and the UI hides
 * the picker outside Tauri.
 */
class BrowserOutputWindow implements OutputWindowController {
  private outputChannel = new BrowserPopupChannel('#/output', 'bible-point-output')
  private stageChannel = new BrowserPopupChannel('#/stage', 'bible-point-stage')

  async listMonitors(): Promise<MonitorInfo[]> {
    return [{ id: 'browser', name: 'Jendela browser', width: 0, height: 0, isPrimary: true }]
  }

  async open(): Promise<boolean> {
    return this.outputChannel.open()
  }

  async close(): Promise<void> {
    this.outputChannel.close()
  }

  onClosed(handler: () => void): () => void {
    return this.outputChannel.onClosed(handler)
  }

  async openStage(): Promise<boolean> {
    return this.stageChannel.open()
  }

  async closeStage(): Promise<void> {
    this.stageChannel.close()
  }

  onStageClosed(handler: () => void): () => void {
    return this.stageChannel.onClosed(handler)
  }
}

// ---------------------------------------------------------------------------
// Tauri
// ---------------------------------------------------------------------------

interface TauriChannelState {
  closedHandlers: Set<() => void>
  unlistenClose: (() => void) | null
}

/**
 * Desktop implementation: borderless, always-on-top windows placed on the
 * chosen displays and switched to fullscreen.
 *
 * Physical position and physical size are applied with `resizable: true`
 * before fullscreen is requested, because fullscreen targets whichever display
 * the window currently occupies and Windows/WebView2 needs explicit physical
 * sizing across mixed-DPI monitors to avoid zoom-cropping.
 */
class TauriOutputWindow implements OutputWindowController {
  private outputState: TauriChannelState = { closedHandlers: new Set(), unlistenClose: null }
  private stageState: TauriChannelState = { closedHandlers: new Set(), unlistenClose: null }

  async listMonitors(): Promise<MonitorInfo[]> {
    const { availableMonitors, primaryMonitor } = await import('@tauri-apps/api/window')
    const [monitors, primary] = await Promise.all([availableMonitors(), primaryMonitor()])

    return monitors.map((m, index) => ({
      id: m.name ?? `monitor-${index}`,
      name: m.name ?? `Layar ${index + 1}`,
      width: m.size.width,
      height: m.size.height,
      isPrimary:
        primary != null &&
        m.position.x === primary.position.x &&
        m.position.y === primary.position.y,
    }))
  }

  async open(monitorId?: string): Promise<boolean> {
    return this.openChannelWindow({
      label: OUTPUT_WINDOW_LABEL,
      url: 'index.html#/output',
      title: 'Bible Point — Output',
      monitorId,
      channel: this.outputState,
    })
  }

  async close(): Promise<void> {
    await this.closeChannelWindow(OUTPUT_WINDOW_LABEL, this.outputState)
  }

  onClosed(handler: () => void): () => void {
    this.outputState.closedHandlers.add(handler)
    return () => this.outputState.closedHandlers.delete(handler)
  }

  async openStage(monitorId?: string): Promise<boolean> {
    return this.openChannelWindow({
      label: STAGE_WINDOW_LABEL,
      url: 'index.html#/stage',
      title: 'Bible Point — Stage / WL',
      monitorId,
      channel: this.stageState,
    })
  }

  async closeStage(): Promise<void> {
    await this.closeChannelWindow(STAGE_WINDOW_LABEL, this.stageState)
  }

  onStageClosed(handler: () => void): () => void {
    this.stageState.closedHandlers.add(handler)
    return () => this.stageState.closedHandlers.delete(handler)
  }

  private async openChannelWindow({
    label,
    url,
    title,
    monitorId,
    channel,
  }: {
    label: string
    url: string
    title: string
    monitorId?: string
    channel: TauriChannelState
  }): Promise<boolean> {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const { availableMonitors, primaryMonitor, PhysicalPosition, PhysicalSize } =
      await import('@tauri-apps/api/window')

    const existing = await WebviewWindow.getByLabel(label)
    if (existing) {
      await existing.setFocus()
      return true
    }

    const [monitors, primary] = await Promise.all([availableMonitors(), primaryMonitor()])
    const infos: MonitorInfo[] = monitors.map((m, index) => ({
      id: m.name ?? `monitor-${index}`,
      name: m.name ?? `Layar ${index + 1}`,
      width: m.size.width,
      height: m.size.height,
      isPrimary:
        primary != null &&
        m.position.x === primary.position.x &&
        m.position.y === primary.position.y,
    }))

    const wantedIndex = monitorId ? infos.findIndex((m) => m.id === monitorId) : -1
    const chosenIndex = wantedIndex >= 0
      ? wantedIndex
      : infos.indexOf(defaultMonitor(infos) ?? infos[0])
    const target = monitors[chosenIndex] ?? monitors[0]

    // With a single display there is nowhere to project *to*. Going fullscreen
    // and always-on-top would bury the control window under an opaque rectangle
    // the operator has no remaining UI to dismiss.
    const projecting = monitors.length > 1

    const scale = target?.scaleFactor ?? 1
    const win = new WebviewWindow(label, {
      url,
      title,
      x: projecting && target ? Math.round(target.position.x / scale) : undefined,
      y: projecting && target ? Math.round(target.position.y / scale) : undefined,
      width: projecting && target ? Math.round(target.size.width / scale) : 1280,
      height: projecting && target ? Math.round(target.size.height / scale) : 720,
      center: !projecting,
      decorations: !projecting,
      alwaysOnTop: projecting,
      skipTaskbar: false,
      focus: false,
      resizable: true,
    })

    const created = await new Promise<boolean>((resolve) => {
      win.once('tauri://created', () => resolve(true))
      win.once('tauri://error', () => resolve(false))
    })
    if (!created) return false

    if (projecting && target) {
      await win.setPosition(new PhysicalPosition(target.position.x, target.position.y))
      await win.setSize(new PhysicalSize(target.size.width, target.size.height))
      await win.setFullscreen(true)
      await win.setCursorVisible(false)
    }

    channel.unlistenClose?.()
    const unlisten = await win.onCloseRequested(() => {
      channel.closedHandlers.forEach((h) => h())
    })
    channel.unlistenClose = unlisten

    return true
  }

  private async closeChannelWindow(label: string, channel: TauriChannelState): Promise<void> {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const win = await WebviewWindow.getByLabel(label)
    await win?.close().catch(() => {})
    channel.unlistenClose?.()
    channel.unlistenClose = null
    channel.closedHandlers.forEach((h) => h())
  }
}

/** The single place the app decides how the projection window is created. */
export const outputWindow: OutputWindowController = isTauri()
  ? new TauriOutputWindow()
  : new BrowserOutputWindow()
