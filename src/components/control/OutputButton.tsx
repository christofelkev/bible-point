import { useState } from 'react'
import { ChevronDown, Monitor, MonitorOff, RefreshCw, Tv } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { Field, Segmented, Select, Slider, Toggle } from '../ui/controls'

/**
 * Dual-channel projection controller in the TopBar:
 * - Channel 1: Audience Projector (`#/output`)
 * - Channel 2: Stage / Worship Leader Monitor (`#/stage`) + quick display settings
 */
export function OutputButton() {
  const outputOpen = useAppStore((s) => s.outputOpen)
  const stageOpen = useAppStore((s) => s.stageOpen)
  const isDesktop = useAppStore((s) => s.isDesktop)
  const monitors = useAppStore((s) => s.monitors)
  const selectedMonitorId = useAppStore((s) => s.selectedMonitorId)
  const stageMonitorId = useAppStore((s) => s.stageMonitorId)
  const stageDisplay = useAppStore((s) => s.stageDisplay)
  const setSelectedMonitor = useAppStore((s) => s.setSelectedMonitor)
  const setStageMonitor = useAppStore((s) => s.setStageMonitor)
  const refreshMonitors = useAppStore((s) => s.refreshMonitors)
  const openOutput = useAppStore((s) => s.openOutput)
  const closeOutput = useAppStore((s) => s.closeOutput)
  const openStage = useAppStore((s) => s.openStage)
  const closeStage = useAppStore((s) => s.closeStage)
  const patchStageDisplay = useAppStore((s) => s.patchStageDisplay)

  const [menuOpen, setMenuOpen] = useState(false)
  const [busyOutput, setBusyOutput] = useState(false)
  const [busyStage, setBusyStage] = useState(false)

  async function toggleOutput() {
    setBusyOutput(true)
    try {
      if (outputOpen) await closeOutput()
      else await openOutput()
    } finally {
      setBusyOutput(false)
    }
  }

  async function toggleStage() {
    setBusyStage(true)
    try {
      if (stageOpen) await closeStage()
      else await openStage()
    } finally {
      setBusyStage(false)
    }
  }

  const monitorOptions =
    monitors.length > 0
      ? monitors.map((m) => ({
          value: m.id,
          label: `${m.name} (${m.width}×${m.height})${m.isPrimary ? ' · Utama' : ''}`,
        }))
      : [{ value: '', label: 'Mendeteksi layar...' }]

  const selectedAudience = monitors.find((m) => m.id === selectedMonitorId)

  return (
    <Popover
      open={menuOpen}
      onOpenChange={(open) => {
        setMenuOpen(open)
        if (open && isDesktop) void refreshMonitors()
      }}
    >
      <div className="relative flex items-stretch shrink-0">
        <button
          type="button"
          onClick={toggleOutput}
          disabled={busyOutput}
          title={outputOpen ? 'Tutup Layar Audience' : 'Buka Layar Audience'}
          className={clsx(
            'h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium transition-colors rounded-l-lg whitespace-nowrap cursor-pointer',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            outputOpen
              ? 'bg-ink-800 text-ink-200 border border-ink-700 hover:bg-ink-700 hover:text-white'
              : 'bg-brand-500 text-ink-950 font-semibold hover:bg-brand-400',
          )}
        >
          {outputOpen ? <MonitorOff size={13} /> : <Monitor size={13} />}
          <span>{outputOpen ? 'Tutup Output' : 'Buka Output'}</span>
          {stageOpen && (
            <span
              title="Stage / WL Monitor aktif"
              className="ml-0.5 inline-flex items-center gap-1 rounded px-1 py-0.5 text-[9px] font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
            >
              WL
            </span>
          )}
        </button>

        <PopoverTrigger asChild>
          <button
            type="button"
            title={
              selectedAudience
                ? `Dual Output & Stage/WL (${selectedAudience.name})`
                : 'Atur Output Audience & Stage/WL'
            }
            className={clsx(
              'h-8 w-7 rounded-r-lg border-l inline-flex items-center justify-center transition-colors cursor-pointer',
              outputOpen
                ? 'bg-ink-800 border-ink-700 border-y border-r text-ink-300 hover:bg-ink-700 hover:text-white'
                : 'bg-brand-500 border-brand-600 text-ink-950 hover:bg-brand-400',
            )}
          >
            <ChevronDown size={12} />
          </button>
        </PopoverTrigger>
      </div>

      <PopoverContent align="end" className="w-[336px] p-0 overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-ink-800 bg-ink-950/60">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
            Dual Output &amp; Stage Monitor
          </span>
          {isDesktop && (
            <button
              type="button"
              title="Muat ulang daftar layar"
              onClick={() => void refreshMonitors()}
              className="h-6 w-6 grid place-items-center rounded text-ink-400 hover:text-white hover:bg-ink-800 transition-colors cursor-pointer"
            >
              <RefreshCw size={12} />
            </button>
          )}
        </div>

        {/* Channel 1: Audience */}
        <div className="px-3.5 py-3 border-b border-ink-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Monitor size={14} className="text-brand-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate">Audience</span>
            </div>
            <button
              type="button"
              onClick={toggleOutput}
              disabled={busyOutput}
              className={clsx(
                'h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50',
                outputOpen
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25'
                  : 'bg-brand-500 text-ink-950 hover:bg-brand-400',
              )}
            >
              {outputOpen ? 'Tutup' : 'Buka'}
            </button>
          </div>

          {isDesktop && (
            <Select
              className="w-full h-7"
              value={selectedMonitorId ?? ''}
              onChange={setSelectedMonitor}
              options={monitorOptions}
            />
          )}
        </div>

        {/* Channel 2: Stage / WL */}
        <div className="px-3.5 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Tv size={14} className="text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate">Stage / WL</span>
            </div>
            <button
              type="button"
              onClick={toggleStage}
              disabled={busyStage}
              className={clsx(
                'h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50',
                stageOpen
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25'
                  : 'bg-emerald-500 text-ink-950 hover:bg-emerald-400',
              )}
            >
              {stageOpen ? 'Tutup Stage' : 'Buka Stage'}
            </button>
          </div>

          {isDesktop && (
            <Select
              className="w-full h-7"
              value={stageMonitorId ?? ''}
              onChange={setStageMonitor}
              options={monitorOptions}
            />
          )}

          <div className="pt-1 space-y-2.5">
            <Field label="Mode Stage">
              <Segmented
                value={stageDisplay.mode}
                onChange={(mode) => patchStageDisplay({ mode })}
                options={[
                  { value: 'confidence', label: 'Confidence' },
                  { value: 'mirror-clean', label: 'Teks Bersih' },
                ]}
              />
            </Field>

            {stageDisplay.mode === 'confidence' && (
              <>
                <Field label="Jam Digital">
                  <Toggle
                    checked={stageDisplay.showClock}
                    onChange={(showClock) => patchStageDisplay({ showClock })}
                  />
                </Field>
                <Field label="Next Slide">
                  <Toggle
                    checked={stageDisplay.showNextSlide}
                    onChange={(showNextSlide) => patchStageDisplay({ showNextSlide })}
                  />
                </Field>
                <Field label="Font WL">
                  <Slider
                    value={Math.round(stageDisplay.fontSizeScale * 100)}
                    min={70}
                    max={160}
                    step={5}
                    suffix="%"
                    onChange={(pct) => patchStageDisplay({ fontSizeScale: pct / 100 })}
                  />
                </Field>
              </>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
