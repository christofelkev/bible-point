import { useEffect, useState } from 'react'
import {
  X,
  Settings,
  SlidersHorizontal,
  Monitor,
  Keyboard,
  Database,
  Minus,
  Plus,
  RotateCcw,
  RefreshCw,
  Download,
  Upload,
  ArrowDownToLine,
  Loader2,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { DEFAULT_SONG_GROUPS, DEFAULT_SECTION_HOTKEYS } from '../../data/songHotkeys'
import { MAX_UI_ZOOM, MIN_UI_ZOOM, isTauri } from '../../services/platform'
import { checkForUpdate, type AvailableUpdate } from '../../services/updater'
import { Button, Field, Segmented, Select, Slider, Toggle } from '../ui/controls'

interface Props {
  isOpen: boolean
  onClose: () => void
  initialTab?: SettingsTab
  availableUpdate?: AvailableUpdate | null
  onUpdateFound?: (update: AvailableUpdate | null) => void
}

export type SettingsTab = 'general' | 'projection' | 'hotkeys' | 'data'

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: 'general', label: 'Umum', icon: SlidersHorizontal },
  { id: 'projection', label: 'Proyeksi', icon: Monitor },
  { id: 'hotkeys', label: 'Hotkey', icon: Keyboard },
  { id: 'data', label: 'Data', icon: Database },
]

const ZOOM_PRESETS = [0.8, 0.9, 1, 1.1, 1.25] as const

const GLOBAL_SHORTCUTS: Array<{ keys: string; label: string }> = [
  { keys: 'Ctrl + = / - / 0', label: 'Zoom UI' },
  { keys: 'F11', label: 'Layar Penuh' },
  { keys: 'Ctrl + 1 / 2', label: 'Alkitab / Live' },
  { keys: 'Ctrl + B / Alt+B', label: 'Panel' },
  { keys: '← / → / Spasi', label: 'Slide' },
  { keys: 'B / C / Esc', label: 'Black / Clear / Idle' },
]

const DOT_COLORS: Record<string, string> = {
  blue: 'bg-blue-400',
  amber: 'bg-amber-400',
  purple: 'bg-purple-400',
  yellow: 'bg-yellow-400',
  emerald: 'bg-emerald-400',
  slate: 'bg-slate-400',
  rose: 'bg-rose-400',
}

const APP_VERSION = import.meta.env.VITE_APP_VERSION || '0.3.2'

export function SettingsModal({
  isOpen,
  onClose,
  initialTab = 'general',
  availableUpdate = null,
  onUpdateFound,
}: Props) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab)
  const [refreshingMonitors, setRefreshingMonitors] = useState(false)
  const [presetBusy, setPresetBusy] = useState(false)
  const [presetStatus, setPresetStatus] = useState<{ text: string; isError?: boolean } | null>(null)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [installingUpdate, setInstallingUpdate] = useState(false)
  const [updateProgress, setUpdateProgress] = useState<number | null>(null)
  const [updateStatus, setUpdateStatus] = useState<{ text: string; isError?: boolean } | null>(null)

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true)
    setUpdateStatus(null)
    try {
      const found = await checkForUpdate()
      onUpdateFound?.(found)
      if (!found) {
        setUpdateStatus({
          text: isTauri() ? 'Sudah versi terbaru' : 'Cek update hanya tersedia di aplikasi desktop',
        })
      } else {
        setUpdateStatus({ text: `Update v${found.version} siap dipasang` })
      }
    } catch (err) {
      setUpdateStatus({
        text: `Gagal memeriksa update: ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      })
    } finally {
      setCheckingUpdate(false)
    }
  }

  const handleInstallUpdate = async () => {
    if (!availableUpdate) return
    setInstallingUpdate(true)
    setUpdateProgress(0)
    setUpdateStatus(null)
    try {
      await availableUpdate.installAndRelaunch((pct) => setUpdateProgress(pct))
    } catch (err) {
      setInstallingUpdate(false)
      setUpdateProgress(null)
      setUpdateStatus({
        text: `Gagal memasang update: ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      })
    }
  }

  const uiZoom = useAppStore((s) => s.uiZoom)
  const setUiZoom = useAppStore((s) => s.setUiZoom)
  const adjustUiZoom = useAppStore((s) => s.adjustUiZoom)
  const startFullscreen = useAppStore((s) => s.startFullscreen)
  const setStartFullscreen = useAppStore((s) => s.setStartFullscreen)
  const resetAllPanels = useAppStore((s) => s.resetAllPanels)

  const monitors = useAppStore((s) => s.monitors)
  const selectedMonitorId = useAppStore((s) => s.selectedMonitorId)
  const setSelectedMonitor = useAppStore((s) => s.setSelectedMonitor)
  const stageMonitorId = useAppStore((s) => s.stageMonitorId)
  const setStageMonitor = useAppStore((s) => s.setStageMonitor)
  const refreshMonitors = useAppStore((s) => s.refreshMonitors)
  const stageDisplay = useAppStore((s) => s.stageDisplay)
  const patchStageDisplay = useAppStore((s) => s.patchStageDisplay)
  const showSafeArea = useAppStore((s) => s.showSafeArea)
  const setShowSafeArea = useAppStore((s) => s.setShowSafeArea)

  const sectionHotkeys = useAppStore((s) => s.sectionHotkeys)
  const setSectionHotkeys = useAppStore((s) => s.setSectionHotkeys)

  const exportThemePresets = useAppStore((s) => s.exportThemePresets)
  const importThemePresets = useAppStore((s) => s.importThemePresets)

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const zoomPercent = Math.round(uiZoom * 100)
  const monitorOptions =
    monitors.length > 0
      ? monitors.map((m) => ({
          value: m.id,
          label: `${m.name} (${m.width}×${m.height})${m.isPrimary ? ' · Utama' : ''}`,
        }))
      : [{ value: '', label: 'Tidak ada layar' }]

  const handleRefreshMonitors = async () => {
    setRefreshingMonitors(true)
    try {
      await refreshMonitors()
    } finally {
      setRefreshingMonitors(false)
    }
  }

  const handleKeyChange = (groupName: string, rawVal: string) => {
    const cleaned = rawVal.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setSectionHotkeys({
      ...DEFAULT_SECTION_HOTKEYS,
      ...sectionHotkeys,
      [groupName]: cleaned,
    })
  }

  const handleExportPresets = async () => {
    setPresetBusy(true)
    setPresetStatus(null)
    try {
      const result = await exportThemePresets()
      if (result) setPresetStatus({ text: 'Tersimpan' })
    } catch (err) {
      setPresetStatus({
        text: err instanceof Error ? err.message : String(err),
        isError: true,
      })
    } finally {
      setPresetBusy(false)
    }
  }

  const handleImportPresets = async () => {
    setPresetBusy(true)
    setPresetStatus(null)
    try {
      const result = await importThemePresets()
      if (result) {
        setPresetStatus({
          text: `Ditambah: ${result.added}, Dilewati: ${result.skipped}`,
        })
      }
    } catch (err) {
      setPresetStatus({
        text: err instanceof Error ? err.message : String(err),
        isError: true,
      })
    } finally {
      setPresetBusy(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-ink-950 border border-ink-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-ink-100"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-ink-800 flex items-center justify-between bg-ink-900/80">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-ink-800 border border-ink-700/60 flex items-center justify-center text-ink-300">
              <Settings size={15} />
            </div>
            <h2 className="text-sm font-bold text-white">Pengaturan</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Tutup (Esc)"
            className="p-1.5 rounded-lg text-ink-400 hover:text-white hover:bg-ink-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-2.5 border-b border-ink-800 bg-ink-900/40 flex items-center gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={clsx(
                  'px-3 py-2 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer -mb-px',
                  active
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-ink-400 hover:text-ink-200',
                )}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto h-[360px] space-y-4">
          {activeTab === 'general' && (
            <div className="space-y-4">
              <Field label="Zoom UI">
                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-lg border border-ink-800 bg-ink-900 p-0.5">
                    <button
                      type="button"
                      onClick={() => adjustUiZoom(-0.1)}
                      disabled={uiZoom <= MIN_UI_ZOOM}
                      title="Perkecil (Ctrl + -)"
                      className="h-7 w-7 rounded-md grid place-items-center text-ink-300 hover:text-white hover:bg-ink-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Minus size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setUiZoom(1)}
                      title="Reset 100%"
                      className="h-7 min-w-[52px] px-2 rounded-md text-xs font-mono font-semibold tabular-nums text-white hover:bg-ink-800 transition-colors cursor-pointer"
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustUiZoom(0.1)}
                      disabled={uiZoom >= MAX_UI_ZOOM}
                      title="Perbesar (Ctrl + =)"
                      className="h-7 w-7 rounded-md grid place-items-center text-ink-300 hover:text-white hover:bg-ink-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Plus size={13} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {ZOOM_PRESETS.map((preset) => {
                      const presetPct = Math.round(preset * 100)
                      const isCurrent = zoomPercent === presetPct
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setUiZoom(preset)}
                          className={clsx(
                            'h-7 px-2 rounded-md text-[11px] font-medium tabular-nums border transition-colors cursor-pointer',
                            isCurrent
                              ? 'bg-brand-500/20 border-brand-500/50 text-brand-400'
                              : 'bg-ink-900 border-ink-800 text-ink-400 hover:text-white hover:border-ink-700',
                          )}
                        >
                          {presetPct}%
                        </button>
                      )
                    })}
                  </div>
                </div>
              </Field>

              <Field label="Layar Penuh Awal">
                <Toggle checked={startFullscreen} onChange={setStartFullscreen} />
              </Field>

              <Field label="Tata Letak Panel">
                <Button
                  size="sm"
                  variant="solid"
                  onClick={resetAllPanels}
                  title="Kembalikan ukuran dan posisi panel"
                >
                  <RotateCcw size={12} />
                  <span>Reset Panel</span>
                </Button>
              </Field>
            </div>
          )}

          {activeTab === 'projection' && (
            <div className="space-y-3.5">
              <Field label="Monitor Audience">
                <Select
                  className="flex-1 min-w-0 h-8"
                  value={selectedMonitorId ?? ''}
                  onChange={setSelectedMonitor}
                  options={monitorOptions}
                />
                <Button
                  size="sm"
                  variant="solid"
                  onClick={() => void handleRefreshMonitors()}
                  disabled={refreshingMonitors}
                  title="Muat ulang daftar monitor"
                >
                  <RefreshCw size={12} className={refreshingMonitors ? 'animate-spin' : ''} />
                </Button>
              </Field>

              <Field label="Monitor Stage / WL">
                <Select
                  className="flex-1 min-w-0 h-8"
                  value={stageMonitorId ?? ''}
                  onChange={setStageMonitor}
                  options={monitorOptions}
                />
              </Field>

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

              <Field label="Jam Stage">
                <Toggle
                  checked={stageDisplay.showClock}
                  onChange={(showClock) => patchStageDisplay({ showClock })}
                />
              </Field>

              <Field label="Slide Berikutnya">
                <Toggle
                  checked={stageDisplay.showNextSlide}
                  onChange={(showNextSlide) => patchStageDisplay({ showNextSlide })}
                />
              </Field>

              <Field label="Skala Font Stage">
                <Slider
                  value={stageDisplay.fontSizeScale}
                  min={0.7}
                  max={1.6}
                  step={0.05}
                  suffix="x"
                  onChange={(fontSizeScale) => patchStageDisplay({ fontSizeScale })}
                />
              </Field>

              <Field label="Safe Area Preview">
                <Toggle checked={showSafeArea} onChange={setShowSafeArea} />
              </Field>
            </div>
          )}

          {activeTab === 'hotkeys' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                    Hotkey Seksi Lagu
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSectionHotkeys({ ...DEFAULT_SECTION_HOTKEYS })}
                    title="Kembalikan ke default"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {DEFAULT_SONG_GROUPS.map((group) => {
                    const key =
                      sectionHotkeys[group.name] ?? DEFAULT_SECTION_HOTKEYS[group.name] ?? ''

                    return (
                      <div
                        key={group.name}
                        className="px-2.5 py-2 rounded-xl bg-ink-900/60 border border-ink-800/80 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={clsx(
                              'w-2 h-2 rounded-full shrink-0',
                              DOT_COLORS[group.color] ?? 'bg-ink-400',
                            )}
                          />
                          <span className="text-xs font-medium text-ink-200 truncate">
                            {group.name}
                          </span>
                        </div>

                        <input
                          type="text"
                          maxLength={1}
                          value={key}
                          onChange={(e) => handleKeyChange(group.name, e.target.value)}
                          placeholder="—"
                          aria-label={`Hotkey ${group.name}`}
                          className="w-7 h-7 rounded-md bg-ink-950 border border-ink-700 text-center font-mono font-bold text-xs text-amber-400 uppercase focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-ink-800 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-400 block">
                  Pintasan Global
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {GLOBAL_SHORTCUTS.map((item) => (
                    <div
                      key={item.keys}
                      className="px-2.5 py-1.5 rounded-lg bg-ink-900/50 border border-ink-800/80 flex items-center justify-between gap-2"
                    >
                      <kbd className="px-1.5 py-0.5 rounded bg-ink-950 border border-ink-700 font-mono text-[10px] text-ink-200 whitespace-nowrap">
                        {item.keys}
                      </kbd>
                      <span className="text-[11px] text-ink-300 truncate">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-4">
              <Field label="Preset Tema">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="solid"
                    disabled={presetBusy}
                    onClick={() => void handleExportPresets()}
                    title="Ekspor preset ke berkas JSON"
                  >
                    <Download size={12} />
                    <span>Ekspor Preset</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="solid"
                    disabled={presetBusy}
                    onClick={() => void handleImportPresets()}
                    title="Impor preset dari berkas JSON"
                  >
                    <Upload size={12} />
                    <span>Impor Preset</span>
                  </Button>
                  {presetStatus && (
                    <span
                      className={clsx(
                        'text-[11px] font-medium',
                        presetStatus.isError ? 'text-red-300' : 'text-emerald-300',
                      )}
                    >
                      {presetStatus.text}
                    </span>
                  )}
                </div>
              </Field>

              <Field label="Versi">
                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center h-6 px-2.5 rounded-md bg-ink-900 border border-ink-800 text-[11px] font-mono text-ink-300">
                    v{APP_VERSION}
                  </span>
                  {availableUpdate ? (
                    <Button
                      size="sm"
                      variant="brand"
                      disabled={installingUpdate}
                      onClick={() => void handleInstallUpdate()}
                    >
                      {installingUpdate ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <ArrowDownToLine size={12} />
                      )}
                      <span>
                        {installingUpdate
                          ? updateProgress != null
                            ? `Mengunduh ${updateProgress}%…`
                            : 'Memasang…'
                          : `Update ke v${availableUpdate.version}`}
                      </span>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="solid"
                      disabled={checkingUpdate || !isTauri()}
                      onClick={() => void handleCheckUpdate()}
                    >
                      <RefreshCw size={12} className={checkingUpdate ? 'animate-spin' : ''} />
                      <span>{checkingUpdate ? 'Memeriksa…' : 'Cek Update'}</span>
                    </Button>
                  )}
                </div>
              </Field>

              {installingUpdate && (
                <div className="rounded-lg border border-ink-800 bg-ink-900 px-3 py-2">
                  <div className="h-1.5 w-full rounded-full bg-ink-800 overflow-hidden">
                    <div
                      className="h-full bg-brand-500 transition-all"
                      style={{ width: `${updateProgress ?? 100}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-ink-400">
                    Aplikasi akan otomatis restart setelah pemasangan selesai. Data Alkitab, lagu, dan pengaturan tetap aman.
                  </p>
                </div>
              )}

              {availableUpdate && availableUpdate.body && !installingUpdate && (
                <div className="rounded-lg border border-brand-500/25 bg-brand-500/5 px-3 py-2.5 max-h-28 overflow-y-auto">
                  <div className="text-[11px] font-semibold text-brand-400 mb-1">
                    Pembaruan v{availableUpdate.version} tersedia
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-300 whitespace-pre-wrap">
                    {availableUpdate.body}
                  </p>
                </div>
              )}

              {updateStatus && (
                <p
                  className={clsx(
                    'text-[11px] font-medium',
                    updateStatus.isError ? 'text-red-300' : 'text-emerald-300',
                  )}
                >
                  {updateStatus.text}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
