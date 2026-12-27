import { useEffect, useState } from 'react'
import { DEFAULT_STAGE_DISPLAY_CONFIG, type ProjectionMode, type ProjectionState } from '../../types/projection'
import { formatRange } from '../../types/bible'
import { VerseStage } from './VerseStage'
import { formatCountdownMs, resolveRemainingMs } from './countdownMath'

interface Props {
  state: ProjectionState
}

const MODE_BADGE: Record<ProjectionMode, { label: string; className: string }> = {
  live: {
    label: 'LIVE',
    className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  },
  clear: {
    label: 'CLEAR',
    className: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  },
  black: {
    label: 'BLACK',
    className: 'bg-red-500/20 text-red-300 border-red-500/50',
  },
  logo: {
    label: 'LOGO',
    className: 'bg-sky-500/20 text-sky-300 border-sky-500/50',
  },
}

function formatDigitalClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function isLowLuminanceHex(color: string): boolean {
  const trimmed = color.trim()
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed)
  const longMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed)
  let r = 255
  let g = 255
  let b = 255
  if (shortMatch) {
    const hex = shortMatch[1]
    r = parseInt(hex[0] + hex[0], 16)
    g = parseInt(hex[1] + hex[1], 16)
    b = parseInt(hex[2] + hex[2], 16)
  } else if (longMatch) {
    const hex = longMatch[1]
    r = parseInt(hex.slice(0, 2), 16)
    g = parseInt(hex.slice(2, 4), 16)
    b = parseInt(hex.slice(4, 6), 16)
  } else {
    return false
  }
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance < 0.45
}

/**
 * Secondary Stage / Worship Leader confidence monitor (`#/stage`).
 *
 * Renders either a pure-black clean mirror of `VerseStage` (`mirror-clean`) or a
 * high-contrast confidence view (`confidence`) with section badge, projection
 * status, live clock, large current lyrics/scripture, and a NEXT preview strip.
 */
export function StageDisplay({ state }: Props) {
  const config = state.stageDisplay ?? DEFAULT_STAGE_DISPLAY_CONFIG
  const [clockText, setClockText] = useState(() => formatDigitalClock(new Date()))
  const [nowMs, setNowMs] = useState(() => Date.now())
  const countdown = state.countdown
  const showStageCountdown = Boolean(
    countdown && countdown.status !== 'idle' && countdown.config.showOnStage,
  )

  useEffect(() => {
    const needClock = config.mode === 'confidence' && config.showClock
    const needCountdown = Boolean(countdown && countdown.status === 'running' && countdown.config.showOnStage)
    if (!needClock && !needCountdown) return
    const intervalMs = needCountdown ? 250 : 1000
    const syncFrame = window.requestAnimationFrame(() => {
      const now = new Date()
      if (needClock) setClockText(formatDigitalClock(now))
      if (needCountdown) setNowMs(now.getTime())
    })
    const timer = window.setInterval(() => {
      const now = new Date()
      if (needClock) setClockText(formatDigitalClock(now))
      if (needCountdown) setNowMs(now.getTime())
    }, intervalMs)
    return () => {
      window.cancelAnimationFrame(syncFrame)
      window.clearInterval(timer)
    }
  }, [config.mode, config.showClock, countdown])

  if (config.mode === 'mirror-clean') {
    const needsLightText = isLowLuminanceHex(state.theme.typography.color)
    return (
      <VerseStage
        state={{
          ...state,
          countdown:
            showStageCountdown && countdown
              ? { ...countdown, config: { ...countdown.config, showOnAudience: true } }
              : null,
          theme: {
            ...state.theme,
            background: { kind: 'solid', color: '#000000' },
            typography: needsLightText
              ? { ...state.theme.typography, color: '#ffffff' }
              : state.theme.typography,
          },
        }}
      />
    )
  }

  const fontScale = Math.min(1.6, Math.max(0.7, config.fontSizeScale ?? 1))
  const { slide, verses, mode, nextSlide, nextLabel } = state
  const isImageSlide = Boolean(slide?.imageUrl)
  const hasSlideText = Boolean(slide && !isImageSlide && slide.lines.length > 0)
  const hasVerses = verses.length > 0
  const hasContent = isImageSlide || hasSlideText || hasVerses

  const sectionBadge = slide
    ? slide.badge || (slide.kind === 'presentation' ? 'SLIDE' : 'LAGU')
    : hasVerses
      ? formatRange(verses)
      : 'STAGE MONITOR'

  const secondaryInfo = slide
    ? [slide.reference, slide.slideProgress].filter(Boolean).join(' · ')
    : hasVerses
      ? (verses[0]?.translationId.split('-')[1]?.toUpperCase() ?? '')
      : ''

  const modeBadge = MODE_BADGE[mode] ?? MODE_BADGE.logo

  // Scale down base size modestly on long passages so stage text stays readable without clipping.
  const verseChars = verses.reduce((sum, v) => sum + v.text.length, 0)
  const verseBaseCqh = verseChars > 260 ? 4.2 : verseChars > 140 ? 5.1 : 6.0
  const slideBaseCqh = slide && slide.lines.length > 5 ? 5.1 : 6.5

  return (
    <div
      className="h-full w-full bg-black text-white flex flex-col overflow-hidden select-none"
      style={{ containerType: 'size' }}
    >
      {/* Top Bar: Section Badge + Status Pill + Live Clock */}
      <header className="shrink-0 flex items-center justify-between gap-[2cqw] px-[3cqw] py-[2.2cqh] border-b border-white/15 bg-zinc-950">
        <div className="min-w-0 flex items-center gap-[1.5cqw]">
          <span
            className="shrink-0 inline-flex items-center px-[1.4cqw] py-[0.5cqh] rounded-md bg-amber-400 text-black font-bold uppercase tracking-wider"
            style={{ fontSize: '2.6cqh' }}
          >
            {sectionBadge}
          </span>
          {secondaryInfo && (
            <span
              className="truncate text-white/65 font-medium"
              style={{ fontSize: '2.4cqh' }}
            >
              {secondaryInfo}
            </span>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-[1.8cqw]">
          {showStageCountdown && countdown && (() => {
            const rem = resolveRemainingMs(countdown, nowMs)
            const expired = rem <= 0
            if (expired && countdown.config.onExpire === 'hide') return null
            const displayMs =
              expired && (countdown.config.onExpire === 'hold' || countdown.config.onExpire === 'message')
                ? 0
                : rem
            const text =
              expired && countdown.config.onExpire === 'message' && countdown.config.expireMessage.trim()
                ? countdown.config.expireMessage.trim()
                : formatCountdownMs(displayMs, countdown.config.format)
            const isWarn = rem <= 60_000
            return (
              <span
                className="inline-flex items-center gap-[0.8cqw] px-[1.4cqw] py-[0.4cqh] rounded-md border font-mono font-bold tabular-nums tracking-tight"
                style={{
                  fontSize: '3.2cqh',
                  color: isWarn ? countdown.config.warningColor : countdown.config.color,
                  borderColor: isWarn ? `${countdown.config.warningColor}88` : 'rgba(255,255,255,0.22)',
                  background: isWarn ? 'rgba(239,68,68,0.18)' : 'rgba(255,255,255,0.08)',
                }}
              >
                {text}
              </span>
            )
          })()}

          <span
            className={`inline-flex items-center gap-[0.8cqw] px-[1.3cqw] py-[0.5cqh] rounded-md border font-bold uppercase tracking-wider ${modeBadge.className}`}
            style={{ fontSize: '2.3cqh' }}
          >
            {mode === 'live' && (
              <span className="h-[1.2cqh] w-[1.2cqh] rounded-full bg-emerald-400 animate-pulse" />
            )}
            {modeBadge.label}
          </span>

          {config.showClock && (
            <time
              className="font-mono font-semibold tabular-nums text-white/90 tracking-tight"
              style={{ fontSize: '3.4cqh' }}
            >
              {clockText}
            </time>
          )}
        </div>
      </header>

      {/* Center Area: Current Lyrics / Verse / Slide Thumbnail */}
      <main className="flex-1 min-h-0 flex items-center justify-center px-[4cqw] py-[3cqh] overflow-hidden">
        {mode === 'black' ? (
          <div className="text-center text-white/40 font-semibold tracking-widest uppercase" style={{ fontSize: '3.6cqh' }}>
            Layar Proyektor Hitam (Black)
          </div>
        ) : mode === 'logo' || !hasContent ? (
          <div className="text-center text-white/45 font-medium" style={{ fontSize: '3.4cqh' }}>
            {mode === 'logo' ? 'Layar Idle (Logo Bible Point)' : 'Menunggu tayangan berikutnya...'}
          </div>
        ) : isImageSlide ? (
          <div className={`w-full h-full flex items-center justify-center ${mode === 'clear' ? 'opacity-50' : ''}`}>
            <img
              src={slide!.imageUrl}
              alt={slide?.badge ?? 'Slide'}
              className="max-w-full max-h-full object-contain rounded-lg border border-white/15"
            />
          </div>
        ) : hasSlideText ? (
          <div
            className={`w-full max-w-[92cqw] max-h-full overflow-y-auto text-center font-semibold tracking-tight ${
              mode === 'clear' ? 'opacity-55' : ''
            }`}
            style={{
              fontSize: `${slideBaseCqh * fontScale}cqh`,
              lineHeight: 1.32,
            }}
          >
            {slide!.lines.map((line, idx) => (
              <div key={idx} className={idx > 0 ? 'mt-[1.1cqh]' : ''}>
                {line}
              </div>
            ))}
          </div>
        ) : (
          <div
            className={`w-full max-w-[92cqw] max-h-full overflow-y-auto text-center font-semibold ${
              mode === 'clear' ? 'opacity-55' : ''
            }`}
            style={{
              fontSize: `${verseBaseCqh * fontScale}cqh`,
              lineHeight: 1.35,
            }}
          >
            {verses.map((v, idx) => (
              <span key={`${v.bookId}-${v.chapter}-${v.verse}`}>
                {idx > 0 && ' '}
                {verses.length > 1 && (
                  <sup
                    className="text-amber-400 font-bold"
                    style={{ fontSize: '0.55em', marginRight: '0.2em' }}
                  >
                    {v.verse}
                  </sup>
                )}
                {v.text}
              </span>
            ))}
          </div>
        )}
      </main>

      {/* Bottom Preview Strip: SELANJUTNYA (NEXT) */}
      {config.showNextSlide && (
        <footer className="shrink-0 border-t border-white/15 bg-zinc-950/90 px-[3cqw] py-[2cqh] flex items-center gap-[2cqw] min-h-[14cqh]">
          <div className="shrink-0 flex flex-col gap-[0.6cqh]">
            <span
              className="font-bold uppercase tracking-[0.16em] text-amber-400"
              style={{ fontSize: '1.9cqh' }}
            >
              SELANJUTNYA (NEXT)
            </span>
            {nextSlide?.badge && (
              <span
                className="inline-flex w-fit items-center px-[0.9cqw] py-[0.3cqh] rounded bg-white/10 text-white/85 font-semibold uppercase"
                style={{ fontSize: '1.8cqh' }}
              >
                {nextSlide.badge}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0 flex items-center gap-[1.5cqw]">
            {nextSlide ? (
              nextSlide.imageUrl ? (
                <>
                  <img
                    src={nextSlide.imageUrl}
                    alt={nextSlide.badge ?? 'Next slide'}
                    className="h-[10cqh] aspect-video object-contain rounded border border-white/20 bg-black shrink-0"
                  />
                  <span className="truncate text-white/80 font-medium" style={{ fontSize: '2.6cqh' }}>
                    {[nextSlide.badge, nextSlide.slideProgress].filter(Boolean).join(' · ') || 'Slide berikutnya'}
                  </span>
                </>
              ) : (
                <p
                  className="text-white/85 font-medium line-clamp-2 leading-snug"
                  style={{ fontSize: '2.8cqh' }}
                >
                  {nextSlide.lines.join(' / ')}
                </p>
              )
            ) : nextLabel ? (
              <p
                className="text-white/85 font-medium line-clamp-2 leading-snug"
                style={{ fontSize: '2.6cqh' }}
              >
                {nextLabel}
              </p>
            ) : (
              <p className="text-white/35 italic" style={{ fontSize: '2.4cqh' }}>
                Akhir bagian — tidak ada slide berikutnya
              </p>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}
