import { describe, expect, test } from 'bun:test'
import { DEFAULT_COUNTDOWN_CONFIG } from '../../types/projection'
import {
  computeInitialDurationMs,
  computeTargetEpochMs,
  formatCountdownMs,
  resolveRemainingMs,
  splitSeconds,
} from './countdownMath'

describe('splitSeconds', () => {
  test('splits hours, minutes, and seconds', () => {
    expect(splitSeconds(3665)).toEqual({ hours: 1, minutes: 1, seconds: 5 })
    expect(splitSeconds(300)).toEqual({ hours: 0, minutes: 5, seconds: 0 })
    expect(splitSeconds(-5)).toEqual({ hours: 0, minutes: 0, seconds: 0 })
  })
})

describe('formatCountdownMs', () => {
  test('formats auto, mm:ss, and hh:mm:ss modes', () => {
    expect(formatCountdownMs(300_000, 'auto')).toBe('05:00')
    expect(formatCountdownMs(3_661_000, 'auto')).toBe('01:01:01')
    expect(formatCountdownMs(4_500_000, 'mm:ss')).toBe('75:00')
    expect(formatCountdownMs(300_000, 'hh:mm:ss')).toBe('00:05:00')
  })

  test('formats negative overtime cleanly', () => {
    expect(formatCountdownMs(-5_200, 'auto')).toBe('-00:05')
    expect(formatCountdownMs(-3_605_000, 'auto')).toBe('-01:00:05')
    expect(formatCountdownMs(-400, 'auto')).toBe('00:00')
  })

  test('rounds positive sub-second remaining up so 10s shows 00:10', () => {
    expect(formatCountdownMs(9_100, 'auto')).toBe('00:10')
    expect(formatCountdownMs(1, 'auto')).toBe('00:01')
    expect(formatCountdownMs(0, 'auto')).toBe('00:00')
  })
})

describe('resolveRemainingMs & targetEpochMs', () => {
  test('computes remaining time for running and paused snapshots', () => {
    const running = {
      status: 'running' as const,
      targetEpochMs: 10_000,
      remainingMs: 5_000,
      config: DEFAULT_COUNTDOWN_CONFIG,
    }
    expect(resolveRemainingMs(running, 7_500)).toBe(2_500)
    expect(resolveRemainingMs(running, 12_000)).toBe(-2_000)

    const paused = { ...running, status: 'paused' as const }
    expect(resolveRemainingMs(paused, 12_000)).toBe(5_000)
  })

  test('rolls target-time forward to tomorrow when already past', () => {
    const now = new Date(2026, 11, 27, 10, 30, 0).getTime()
    const targetConfig = { ...DEFAULT_COUNTDOWN_CONFIG, mode: 'target-time' as const, targetTime: '09:00' }
    const target = new Date(computeTargetEpochMs(targetConfig, now))
    expect(target.getDate()).toBe(28)
    expect(target.getHours()).toBe(9)
    expect(target.getMinutes()).toBe(0)
    expect(computeInitialDurationMs(targetConfig, now)).toBe(22.5 * 3600 * 1000)
  })
})
