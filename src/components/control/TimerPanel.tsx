import { useEffect, useState } from 'react'
import { BellRing, Clock, Monitor, Pause, Play, RotateCcw, Sliders, Timer } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import type {
  CountdownExpireAction,
  CountdownFormat,
  CountdownPosition,
} from '../../types/projection'
import {
  formatCountdownMs,
  resolveRemainingMs,
  splitSeconds,
} from '../stage/countdownMath'
import {
  Button,
  ColorField,
  Field,
  Section,
  Segmented,
  Select,
  Slider,
  Toggle,
} from '../ui/controls'

const QUICK_PRESETS = [
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '15m', seconds: 900 },
  { label: '30m', seconds: 1800 },
  { label: '45m', seconds: 2700 },
  { label: '60m', seconds: 3600 },
]

const POSITION_OPTIONS: Array<{ value: CountdownPosition; label: string }> = [
  { value: 'fullscreen', label: 'Layar Penuh' },
  { value: 'bottom-center', label: 'Tengah Bawah' },
  { value: 'top-left', label: 'Kiri Atas' },
  { value: 'top-right', label: 'Kanan Atas' },
  { value: 'bottom-left', label: 'Kiri Bawah' },
  { value: 'bottom-right', label: 'Kanan Bawah' },
]

const FORMAT_OPTIONS: Array<{ value: CountdownFormat; label: string }> = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'mm:ss', label: 'MM:SS' },
  { value: 'hh:mm:ss', label: 'HH:MM:SS' },
]

const EXPIRE_OPTIONS: Array<{ value: CountdownExpireAction; label: string }> = [
  { value: 'overtime', label: 'Lanjut Merah (Overtime)' },
  { value: 'hold', label: 'Tahan di 00:00' },
  { value: 'message', label: 'Tampilkan Pesan' },
  { value: 'hide', label: 'Otomatis Sembunyi' },
]

function clampInt(raw: string, min: number, max: number): number {
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n)) return min
  return Math.min(max, Math.max(min, n))
}

/** Right-panel controls for configuring and driving the worship/sermon countdown. */
export function TimerPanel() {
  const countdown = useAppStore((s) => s.countdown)
  const patchCountdownConfig = useAppStore((s) => s.patchCountdownConfig)
  const startCountdown = useAppStore((s) => s.startCountdown)
  const pauseCountdown = useAppStore((s) => s.pauseCountdown)
  const resetCountdown = useAppStore((s) => s.resetCountdown)
  const adjustCountdownMs = useAppStore((s) => s.adjustCountdownMs)

  const { config, status } = countdown
  const isRunning = status === 'running'
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [isRunning])

  const remainingMs = resolveRemainingMs(countdown, nowMs)
  const { hours, minutes, seconds } = splitSeconds(config.durationSeconds)
  const expired = remainingMs <= 0
  const isWarn = status !== 'idle' && remainingMs <= 60_000

  function setDurationParts(nextH: number, nextM: number, nextS: number) {
    patchCountdownConfig({
      mode: 'duration',
      durationSeconds: Math.max(0, nextH * 3600 + nextM * 60 + nextS),
    })
  }

  const displayReadout =
    expired && config.onExpire === 'hold'
      ? formatCountdownMs(0, config.format)
      : formatCountdownMs(remainingMs, config.format)

  return (
    <div className="flex-1 overflow-y-auto bg-ink-950/60 p-2.5 space-y-2.5">
      <Section
        title="Kontrol"
        icon={<Timer size={13} />}
        accent="emerald"
        collapsible={false}
        action={
          <span
            className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
              status === 'running'
                ? 'bg-emerald-500/20 text-emerald-300'
                : status === 'paused'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-ink-800 text-ink-400'
            }`}
          >
            {status === 'running' ? 'Jalan' : status === 'paused' ? 'Jeda' : 'Siap'}
          </span>
        }
      >
        <div
          className="rounded-lg border border-ink-800 bg-ink-950 py-3 px-3 text-center font-mono text-3xl font-bold tabular-nums tracking-tight"
          style={{ color: isWarn ? config.warningColor : config.color }}
        >
          {displayReadout}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {isRunning ? (
            <Button variant="solid" onClick={pauseCountdown} className="justify-center">
              <Pause size={13} /> Jeda
            </Button>
          ) : (
            <Button variant="brand" onClick={startCountdown} className="justify-center">
              <Play size={13} /> {status === 'paused' ? 'Lanjut' : 'Mulai'}
            </Button>
          )}
          <Button variant="solid" onClick={resetCountdown} className="justify-center">
            <RotateCcw size={13} /> Reset
          </Button>
          <div className="grid grid-cols-2 gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => adjustCountdownMs(-60_000)}
              title="Kurangi 1 menit"
              className="justify-center px-1 border border-ink-800"
            >
              -1m
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => adjustCountdownMs(60_000)}
              title="Tambah 1 menit"
              className="justify-center px-1 border border-ink-800"
            >
              +1m
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Waktu" icon={<Clock size={13} />} accent="sky">
        <Field label="Mode">
          <Segmented
            value={config.mode}
            options={[
              { value: 'duration', label: 'Durasi' },
              { value: 'target-time', label: 'Target Jam' },
            ]}
            onChange={(mode) => patchCountdownConfig({ mode })}
          />
        </Field>

        {config.mode === 'duration' ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <NumberInput
                label="Jam"
                value={hours}
                min={0}
                max={99}
                onChange={(h) => setDurationParts(h, minutes, seconds)}
              />
              <NumberInput
                label="Menit"
                value={minutes}
                min={0}
                max={59}
                onChange={(m) => setDurationParts(hours, m, seconds)}
              />
              <NumberInput
                label="Detik"
                value={seconds}
                min={0}
                max={59}
                onChange={(s) => setDurationParts(hours, minutes, s)}
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.seconds}
                  type="button"
                  onClick={() =>
                    patchCountdownConfig({ mode: 'duration', durationSeconds: preset.seconds })
                  }
                  className={`h-6 px-2 rounded-md text-[10px] font-medium border transition-colors cursor-pointer ${
                    config.durationSeconds === preset.seconds
                      ? 'bg-brand-500/20 border-brand-500/50 text-brand-300'
                      : 'bg-ink-950 border-ink-800 text-ink-400 hover:text-white hover:border-ink-600'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <Field label="Jam Target">
            <input
              type="time"
              value={config.targetTime}
              onChange={(e) => patchCountdownConfig({ targetTime: e.target.value })}
              className="flex-1 h-7 px-2 rounded-md bg-ink-900 border border-ink-800 text-xs text-white focus:outline-none focus:border-ink-600"
            />
          </Field>
        )}

        <Field label="Format">
          <Select
            value={config.format}
            options={FORMAT_OPTIONS}
            onChange={(format) => patchCountdownConfig({ format })}
            className="flex-1"
          />
        </Field>
      </Section>

      <Section title="Target Layar" icon={<Monitor size={13} />} accent="brand">
        <Field label="Proyektor" hint="Layar jemaat">
          <Toggle
            checked={config.showOnAudience}
            onChange={(showOnAudience) => patchCountdownConfig({ showOnAudience })}
          />
        </Field>
        <Field label="Stage / WL" hint="Layar pendeta">
          <Toggle
            checked={config.showOnStage}
            onChange={(showOnStage) => patchCountdownConfig({ showOnStage })}
          />
        </Field>
      </Section>

      <Section title="Tampilan" icon={<Sliders size={13} />} accent="violet">
        <Field label="Posisi">
          <Select
            value={config.position}
            options={POSITION_OPTIONS}
            onChange={(position) => patchCountdownConfig({ position })}
            className="flex-1"
          />
        </Field>

        <Field label="Ukuran">
          <Slider
            value={config.size}
            min={3}
            max={32}
            step={1}
            suffix=" cqh"
            onChange={(size) => patchCountdownConfig({ size })}
          />
        </Field>

        <Field label="Label">
          <input
            type="text"
            value={config.label}
            onChange={(e) => patchCountdownConfig({ label: e.target.value })}
            placeholder="Ibadah Segera Dimulai"
            className="flex-1 min-w-0 h-7 px-2 rounded-md bg-ink-900 border border-ink-800 text-xs text-white placeholder:text-ink-500 focus:outline-none focus:border-ink-600"
          />
        </Field>

        <Field label="Warna">
          <ColorField
            value={config.color}
            onChange={(color) => patchCountdownConfig({ color })}
          />
        </Field>

        <Field label="Peringatan" hint="< 1 menit">
          <ColorField
            value={config.warningColor}
            onChange={(warningColor) => patchCountdownConfig({ warningColor })}
          />
        </Field>

        {config.position !== 'fullscreen' && (
          <Field label="Kotak Latar">
            <Toggle
              checked={config.showBackdrop}
              onChange={(showBackdrop) => patchCountdownConfig({ showBackdrop })}
            />
          </Field>
        )}
      </Section>

      <Section title="Saat Waktu Habis" icon={<BellRing size={13} />} accent="rose">
        <Field label="Aksi">
          <Select
            value={config.onExpire}
            options={EXPIRE_OPTIONS}
            onChange={(onExpire) => patchCountdownConfig({ onExpire })}
            className="flex-1"
          />
        </Field>

        {config.onExpire === 'message' && (
          <Field label="Pesan">
            <input
              type="text"
              value={config.expireMessage}
              onChange={(e) => patchCountdownConfig({ expireMessage: e.target.value })}
              placeholder="Ibadah Dimulai"
              className="flex-1 min-w-0 h-7 px-2 rounded-md bg-ink-900 border border-ink-800 text-xs text-white placeholder:text-ink-500 focus:outline-none focus:border-ink-600"
            />
          </Field>
        )}
      </Section>
    </div>
  )
}

function NumberInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="block">
      <span className="block mb-1 text-[10px] font-medium uppercase tracking-wider text-ink-400">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clampInt(e.target.value, min, max))}
        className="w-full h-8 px-2 rounded-md bg-ink-900 border border-ink-800 text-xs text-white text-center font-mono tabular-nums focus:outline-none focus:border-ink-600"
      />
    </label>
  )
}
