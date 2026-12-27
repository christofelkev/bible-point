import { isTauri } from '../platform'

export interface AvailableUpdate {
  version: string
  date?: string
  body?: string
  /** Downloads the signed installer, verifies its signature, installs, and relaunches. */
  installAndRelaunch: (onProgress?: (percent: number | null) => void) => Promise<void>
}

/**
 * Checks GitHub Releases (`latest.json`) for a newer signed build.
 *
 * All `@tauri-apps/*` imports stay dynamic so browser dev mode (`npm run dev`)
 * never pulls desktop-only plugins into the initial bundle.
 */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  if (!isTauri()) return null

  const { check } = await import('@tauri-apps/plugin-updater')
  const update = await check()
  if (!update) return null

  return {
    version: update.version,
    date: update.date,
    body: update.body,
    async installAndRelaunch(onProgress) {
      let downloaded = 0
      let total: number | undefined

      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data.contentLength
          downloaded = 0
          onProgress?.(total ? 0 : null)
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength
          if (total && total > 0) {
            onProgress?.(Math.min(100, Math.round((downloaded * 100) / total)))
          } else {
            onProgress?.(null)
          }
        } else if (event.event === 'Finished') {
          onProgress?.(100)
        }
      })

      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    },
  }
}
