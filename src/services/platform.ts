/**
 * Whether the app is running inside the Tauri shell rather than a plain browser.
 *
 * Tauri injects `__TAURI_INTERNALS__` before any application code runs, so this
 * is safe to call at module scope. The check exists so the same bundle can be
 * developed in a browser and shipped in the desktop shell.
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * Checks whether the application window is currently in fullscreen mode.
 */
export async function isAppFullscreen(): Promise<boolean> {
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      return await getCurrentWindow().isFullscreen()
    } catch {
      return false
    }
  }
  return typeof document !== 'undefined' && !!document.fullscreenElement
}

/**
 * Toggles the application between fullscreen and windowed mode.
 */
export async function toggleAppFullscreen(): Promise<boolean> {
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      const current = await win.isFullscreen()
      await win.setFullscreen(!current)
      return !current
    } catch {
      return false
    }
  }

  try {
    if (typeof document !== 'undefined') {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
        return true
      } else {
        await document.exitFullscreen()
        return false
      }
    }
  } catch {
    return false
  }
  return false
}

export const MIN_UI_ZOOM = 0.75
export const MAX_UI_ZOOM = 1.5

export function clampUiZoom(zoom: number): number {
  const safe = Number.isFinite(zoom) ? zoom : 1
  return Math.round(Math.max(MIN_UI_ZOOM, Math.min(MAX_UI_ZOOM, safe)) * 100) / 100
}

/**
 * Sets application fullscreen state explicitly (no toggle).
 */
export async function setAppFullscreen(fullscreen: boolean): Promise<void> {
  if (isTauri()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      await getCurrentWindow().setFullscreen(fullscreen)
    } catch {
      // Ignore if window handle is unavailable during teardown
    }
    return
  }

  try {
    if (typeof document !== 'undefined') {
      if (fullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      } else if (!fullscreen && document.fullscreenElement) {
        await document.exitFullscreen()
      }
    }
  } catch {
    // Browser blocks programmatic fullscreen without user gesture
  }
}

/**
 * Applies zoom only to the current control window/webview.
 * Never call this from output or stage routes.
 */
export async function setAppUiZoom(zoom: number): Promise<void> {
  const clamped = clampUiZoom(zoom)
  if (isTauri()) {
    try {
      const { getCurrentWebview } = await import('@tauri-apps/api/webview')
      await getCurrentWebview().setZoom(clamped)
      return
    } catch {
      // Fall back to CSS zoom if webview zoom fails
    }
  }

  if (typeof document !== 'undefined') {
    document.documentElement.style.zoom = clamped === 1 ? '' : String(clamped)
  }
}

