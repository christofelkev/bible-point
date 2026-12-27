import { useEffect, useState } from 'react'
import type { CountdownPosition, CountdownSnapshot } from '../../types/projection'
import { formatCountdownMs, resolveRemainingMs } from './countdownMath'

interface Props {
  countdown: CountdownSnapshot
  fontFamily?: string
  textShadow?: string
}

function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [running])
  return now
}

const CORNER_CLASS: Record<Exclude<CountdownPosition, 'fullscreen'>, string> = {
  'top-left': 'top-[4cqh] left-[4cqw] items-start text-left',
  'top-right': 'top-[4cqh] right-[4cqw] items-end text-right',
  'bottom-left': 'bottom-[4cqh] left-[4cqw] items-start text-left',
  'bottom-right': 'bottom-[4cqh] right-[4cqw] items-end text-right',
  'bottom-center': 'bottom-[4cqh] left-1/2 -translate-x-1/2 items-center text-center',
}

/**
 * Shared countdown overlay rendered inside `VerseStage` (both preview & output).
 *
 * Uses `targetEpochMs` with a local 250ms tick so every window stays aligned
 * without firing IPC updates every second.
 */
export function CountdownOverlay({ countdown, fontFamily, textShadow }: Props) {
  const isRunning = countdown.status === 'running'
  const now = useNow(isRunning)
  const { config } = countdown

  const remainingMs = resolveRemainingMs(countdown, now)
  const expired = remainingMs <= 0
  const warning = remainingMs <= 60_000

  if (expired && config.onExpire === 'hide') {
    return null
  }

  const displayMs =
    expired && (config.onExpire === 'hold' || config.onExpire === 'message')
      ? 0
      : remainingMs
  const displayText =
    expired && config.onExpire === 'message' && config.expireMessage.trim()
      ? config.expireMessage.trim()
      : formatCountdownMs(displayMs, config.format)

  const activeColor = warning ? config.warningColor : config.color
  const digitSize = Math.min(36, Math.max(2, config.size))
  const labelSize = Math.max(1.8, Math.min(6, digitSize * 0.24))

  if (config.position === 'fullscreen') {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-[6cqw] text-center pointer-events-none select-none">
        {config.label.trim() && (
          <div
            className="font-medium uppercase tracking-[0.18em] opacity-85 mb-[1.8cqh]"
            style={{
              fontSize: `${labelSize}cqh`,
              color: config.color,
              fontFamily,
              textShadow,
            }}
          >
            {config.label}
          </div>
        )}
        <div
          className="font-bold tabular-nums leading-none tracking-tight"
          style={{
            fontSize: `${expired && config.onExpire === 'message' ? Math.min(digitSize, 12) : digitSize}cqh`,
            color: activeColor,
            fontFamily,
            textShadow: textShadow || '0 4px 28px rgba(0,0,0,0.45)',
          }}
        >
          {displayText}
        </div>
      </div>
    )
  }

  const cornerClass = CORNER_CLASS[config.position]
  return (
    <div
      className={`absolute z-10 flex flex-col pointer-events-none select-none ${cornerClass}`}
      style={{
        padding: config.showBackdrop ? `${Math.max(0.8, digitSize * 0.14)}cqh ${Math.max(1.4, digitSize * 0.28)}cqw` : 0,
        borderRadius: config.showBackdrop ? '1.2cqh' : 0,
        background: config.showBackdrop ? 'rgba(0, 0, 0, 0.58)' : 'transparent',
        backdropFilter: config.showBackdrop ? 'blur(6px)' : undefined,
      }}
    >
      {config.label.trim() && (
        <div
          className="font-medium uppercase tracking-[0.14em] opacity-85 mb-[0.4cqh]"
          style={{
            fontSize: `${Math.max(1.4, Math.min(3.5, digitSize * 0.24))}cqh`,
            color: config.color,
            fontFamily,
          }}
        >
          {config.label}
        </div>
      )}
      <div
        className="font-bold tabular-nums leading-none tracking-tight"
        style={{
          fontSize: `${expired && config.onExpire === 'message' ? Math.min(digitSize, 7) : digitSize}cqh`,
          color: activeColor,
          fontFamily,
          textShadow: config.showBackdrop ? undefined : textShadow || '0 2px 14px rgba(0,0,0,0.65)',
        }}
      >
        {displayText}
      </div>
    </div>
  )
}
