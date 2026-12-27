import type { CountdownConfig, CountdownFormat, CountdownSnapshot } from '../../types/projection'

/** Splits total seconds into clamped hours, minutes, and seconds inputs. */
export function splitSeconds(totalSeconds: number): { hours: number; minutes: number; seconds: number } {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return { hours, minutes, seconds }
}

/** Computes initial remaining milliseconds from the active countdown config. */
export function computeInitialDurationMs(config: CountdownConfig, nowMs = Date.now()): number {
  if (config.mode === 'target-time') {
    const targetEpoch = computeTargetEpochMs(config, nowMs)
    return Math.max(0, targetEpoch - nowMs)
  }
  return Math.max(0, Math.floor(config.durationSeconds)) * 1000
}

/**
 * Resolves the absolute target timestamp when starting a countdown.
 * In `target-time` mode, if the target clock time has already passed today,
 * it rolls over to the same time tomorrow.
 */
export function computeTargetEpochMs(config: CountdownConfig, nowMs = Date.now()): number {
  if (config.mode === 'target-time') {
    const match = /^(\d{1,2}):(\d{2})$/.exec(config.targetTime.trim())
    if (match) {
      const hh = Math.min(23, Math.max(0, Number(match[1])))
      const mm = Math.min(59, Math.max(0, Number(match[2])))
      const target = new Date(nowMs)
      target.setHours(hh, mm, 0, 0)
      if (target.getTime() <= nowMs) {
        target.setDate(target.getDate() + 1)
      }
      return target.getTime()
    }
  }
  return nowMs + Math.max(0, Math.floor(config.durationSeconds)) * 1000
}

/** Computes current remaining milliseconds from a snapshot (may be negative). */
export function resolveRemainingMs(snapshot: CountdownSnapshot, nowMs = Date.now()): number {
  if (snapshot.status === 'running' && snapshot.targetEpochMs != null) {
    return snapshot.targetEpochMs - nowMs
  }
  return snapshot.remainingMs
}

/** Formats milliseconds into a clock string (`mm:ss`, `hh:mm:ss`, or `-mm:ss`). */
export function formatCountdownMs(ms: number, format: CountdownFormat = 'auto'): string {
  const isNegative = ms < 0
  // Round remaining positive time up to whole seconds so a 10s timer displays
  // "00:10" momentarily and hits "00:00" only when fully elapsed.
  const totalSeconds = isNegative
    ? Math.floor(Math.abs(ms) / 1000)
    : Math.ceil(Math.max(0, ms) / 1000)

  const sign = isNegative && totalSeconds > 0 ? '-' : ''
  const pad = (n: number) => String(n).padStart(2, '0')

  if (format === 'mm:ss') {
    const mins = Math.floor(totalSeconds / 60)
    const secs = totalSeconds % 60
    return `${sign}${pad(mins)}:${pad(secs)}`
  }

  const hours = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60

  if (format === 'hh:mm:ss' || hours > 0) {
    return `${sign}${pad(hours)}:${pad(mins)}:${pad(secs)}`
  }
  return `${sign}${pad(mins)}:${pad(secs)}`
}
