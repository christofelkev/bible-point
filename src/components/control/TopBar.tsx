import { useEffect, useState } from 'react'
import { Search, CornerDownLeft, BookOpen, Radio, Settings, Maximize2, Minimize2 } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { Select } from '../ui/controls'
import { OutputButton } from './OutputButton'
import { SettingsModal } from './SettingsModal'
import { isAppFullscreen, toggleAppFullscreen } from '../../services/platform'

/**
 * The omnibox doubles as reference jump and full-text search.
 *
 * Typing something that parses as a reference ("yoh 3:16") and pressing Enter
 * navigates straight there; anything else searches the active translation. One
 * box means the operator never has to decide which field to use mid-service.
 */
export function TopBar() {
  const translations = useAppStore((s) => s.translations)
  const activeTranslationId = useAppStore((s) => s.activeTranslationId)
  const setTranslation = useAppStore((s) => s.setTranslation)
  const runSearch = useAppStore((s) => s.runSearch)
  const clearSearch = useAppStore((s) => s.clearSearch)
  const jumpToReference = useAppStore((s) => s.jumpToReference)
  const workspaceMode = useAppStore((s) => s.workspaceMode)
  const setWorkspaceMode = useAppStore((s) => s.setWorkspaceMode)

  const [query, setQuery] = useState('')
  const [flash, setFlash] = useState<'none' | 'miss'>('none')
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    void isAppFullscreen().then(setIsFullscreen)

    const handleResize = () => {
      void isAppFullscreen().then(setIsFullscreen)
    }
    window.addEventListener('resize', handleResize)
    document.addEventListener('fullscreenchange', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      document.removeEventListener('fullscreenchange', handleResize)
    }
  }, [])

  const handleToggleFullscreen = async () => {
    const next = await toggleAppFullscreen()
    setIsFullscreen(next)
  }

  const installed = translations.filter((t) => t.installed)

  // Search as the operator types, but never on a reference-looking string —
  // those are meant for Enter, and searching them would only churn the list.
  useEffect(() => {
    const looksLikeReference = /\d/.test(query)
    if (looksLikeReference) return
    const timer = setTimeout(() => {
      if (query.trim().length >= 2) runSearch(query)
      else clearSearch()
    }, 180)
    return () => clearTimeout(timer)
  }, [query, runSearch, clearSearch])

  async function onSubmit() {
    const value = query.trim()
    if (!value) return
    const jumped = await jumpToReference(value)
    if (jumped) {
      clearSearch()
      setQuery('')
    } else {
      await runSearch(value)
      setFlash('miss')
      setTimeout(() => setFlash('none'), 600)
    }
  }

  return (
    <header className="h-12 shrink-0 flex items-center gap-2 md:gap-3 px-2.5 md:px-3 border-b border-ink-800 bg-ink-900 min-w-0">
      <div className="flex items-center gap-2 pr-0.5 shrink-0 min-w-0">
        <img
          src="/app-logo.png"
          alt="Bible Point"
          className="h-6 w-6 rounded-md shadow-xs object-cover shrink-0"
        />
        <span className="hidden sm:inline text-[13px] font-semibold tracking-tight truncate">
          Bible Point
        </span>
      </div>

      {/* Mode Switcher Pill */}
      <div className="flex items-center rounded-lg p-0.5 bg-ink-950 border border-ink-800 shrink-0">
        <button
          onClick={() => setWorkspaceMode('bible')}
          title="Mode Alkitab (Ctrl+1)"
          className={clsx(
            'flex items-center gap-1.5 px-2 md:px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
            workspaceMode === 'bible'
              ? 'bg-brand-500 text-ink-950 font-semibold shadow-sm'
              : 'text-ink-400 hover:text-white',
          )}
        >
          <BookOpen size={13} />
          <span>Alkitab</span>
        </button>
        <button
          onClick={() => setWorkspaceMode('live')}
          title="Mode Live / Presentasi Pujian (Ctrl+2)"
          className={clsx(
            'flex items-center gap-1.5 px-2 md:px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
            workspaceMode === 'live'
              ? 'bg-amber-400 text-ink-950 font-semibold shadow-sm'
              : 'text-ink-400 hover:text-white',
          )}
        >
          <Radio size={13} />
          <span>Live</span>
        </button>
      </div>

      {workspaceMode === 'bible' ? (
        <>
          {installed.length > 0 ? (
            <Select
              value={activeTranslationId}
              onChange={(id) => setTranslation(id)}
              options={installed.map((t) => ({ value: t.id, label: `${t.abbrev} — ${t.name}` }))}
              className="h-8 max-w-[200px] min-w-[88px] shrink"
            />
          ) : (
            <span className="text-[11px] text-ink-400 px-1 truncate min-w-0">
              Belum ada terjemahan
            </span>
          )}

          <div
            className={clsx(
              'relative flex-1 min-w-[100px] max-w-[520px] h-8 flex items-center rounded-lg border bg-ink-950 transition-colors',
              flash === 'miss' ? 'border-red-500/60' : 'border-ink-800 focus-within:border-ink-600',
            )}
          >
            <Search size={13} className="absolute left-2.5 text-ink-400 shrink-0 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSubmit()
                if (e.key === 'Escape') { setQuery(''); clearSearch() }
              }}
              placeholder="Cari kata atau ketik referensi — mis. yoh 3:16"
              className="w-full min-w-0 h-full bg-transparent pl-8 pr-2.5 lg:pr-16 text-xs text-white placeholder:text-ink-400 focus:outline-none"
            />
            <kbd className="hidden lg:flex absolute right-2 items-center gap-1 text-[9px] text-ink-400 border border-ink-700 rounded px-1 py-0.5 pointer-events-none">
              <CornerDownLeft size={9} /> jump
            </kbd>
          </div>
        </>
      ) : null}

      <div className="ml-auto flex items-center gap-1.5 md:gap-2 shrink-0">
        <button
          onClick={handleToggleFullscreen}
          title={isFullscreen ? 'Mode Jendela (F11)' : 'Layar Penuh (F11)'}
          className="h-8 w-8 shrink-0 rounded-lg border border-ink-800 bg-ink-950 hover:bg-ink-900 text-ink-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>

        <button
          onClick={() => setIsSettingsOpen(true)}
          title="Pengaturan"
          className="h-8 w-8 shrink-0 rounded-lg border border-ink-800 bg-ink-950 hover:bg-ink-900 text-ink-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Settings size={15} />
        </button>

        <OutputButton />
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </header>
  )
}
