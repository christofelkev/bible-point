import { useEffect, useRef, useState } from 'react'
import {
  Search,
  CornerDownLeft,
  BookOpen,
  Radio,
  Settings,
  Maximize2,
  Minimize2,
  X,
  ArrowDownToLine,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { bibleSource } from '../../services/bible'
import { checkForUpdate, type AvailableUpdate } from '../../services/updater'
import { Select } from '../ui/controls'
import { OutputButton } from './OutputButton'
import { SettingsModal, type SettingsTab } from './SettingsModal'
import { isAppFullscreen, toggleAppFullscreen } from '../../services/platform'

/**
 * The omnibox doubles as instant book/reference jump and full-text search.
 *
 * Book matches and reference previews update synchronously as the operator
 * types ("kis" -> Kisah Para Rasul, "yoh 3:16" -> live verse card). Pressing
 * Enter opens the top match; Shift+Enter projects it straight to the output.
 */
export function TopBar() {
  const translations = useAppStore((s) => s.translations)
  const activeTranslationId = useAppStore((s) => s.activeTranslationId)
  const setTranslation = useAppStore((s) => s.setTranslation)
  const setSearchPreview = useAppStore((s) => s.setSearchPreview)
  const runSearch = useAppStore((s) => s.runSearch)
  const clearSearch = useAppStore((s) => s.clearSearch)
  const jumpToReference = useAppStore((s) => s.jumpToReference)
  const openChapter = useAppStore((s) => s.openChapter)
  const goLive = useAppStore((s) => s.goLive)
  const searchQuery = useAppStore((s) => s.searchQuery)
  const searchReference = useAppStore((s) => s.searchReference)
  const searchBookMatches = useAppStore((s) => s.searchBookMatches)
  const searchReferencePreview = useAppStore((s) => s.searchReferencePreview)
  const searchResults = useAppStore((s) => s.searchResults)
  const workspaceMode = useAppStore((s) => s.workspaceMode)
  const setWorkspaceMode = useAppStore((s) => s.setWorkspaceMode)

  const inputRef = useRef<HTMLInputElement>(null)
  const [flash, setFlash] = useState<'none' | 'miss'>('none')
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general')
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Silent startup check: never interrupts offline Sunday services.
  useEffect(() => {
    let active = true
    void checkForUpdate()
      .then((found) => {
        if (active && found) setAvailableUpdate(found)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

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

  // Ctrl+F / Ctrl+K focuses the Bible omnibox from anywhere in Bible mode.
  useEffect(() => {
    if (workspaceMode !== 'bible') return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [workspaceMode])

  const handleToggleFullscreen = async () => {
    const next = await toggleAppFullscreen()
    setIsFullscreen(next)
  }

  const installed = translations.filter((t) => t.installed)

  // Book matches update synchronously in `setSearchPreview`; debounce only the
  // async chapter preview / FTS5 prefix query so typing stays snappy.
  useEffect(() => {
    if (searchQuery.trim().length < 2) return
    const timer = setTimeout(() => {
      void runSearch(searchQuery)
    }, 100)
    return () => clearTimeout(timer)
  }, [searchQuery, runSearch])

  async function onSubmit(goLiveImmediately = false) {
    const value = searchQuery.trim()
    if (!value) return

    if (goLiveImmediately) {
      if (searchReferencePreview.length > 0) {
        goLive(searchReferencePreview)
        return
      }
      if (searchReference) {
        const verses = await bibleSource.lookupReference(activeTranslationId, value)
        if (verses.length > 0) {
          goLive(verses)
          return
        }
      }
      if (searchResults.length > 0) {
        goLive([searchResults[0]])
        return
      }
    }

    const jumped = await jumpToReference(value)
    if (jumped) {
      clearSearch()
      return
    }

    if (
      searchBookMatches.length > 0 &&
      value.length >= 3 &&
      /^[1-3]?\s*[a-z][a-z\s-]*$/i.test(value)
    ) {
      await openChapter(searchBookMatches[0].id, 1)
      clearSearch()
      return
    }

    await runSearch(value)
    if (!searchReference && searchBookMatches.length === 0) {
      setFlash('miss')
      setTimeout(() => setFlash('none'), 600)
    }
  }

  const badgeLabel = searchReference
    ? 'buka'
    : searchBookMatches.length > 0
      ? 'kitab'
      : 'cari'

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
              ref={inputRef}
              value={searchQuery}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setSearchPreview(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void onSubmit(e.shiftKey)
                }
                if (e.key === 'Escape') {
                  clearSearch()
                }
              }}
              placeholder="Cari kata, kitab, atau referensi — mis. kis, yoh 3:16"
              className="w-full min-w-0 h-full bg-transparent pl-8 pr-8 lg:pr-24 text-xs text-white placeholder:text-ink-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  clearSearch()
                  inputRef.current?.focus()
                }}
                title="Bersihkan pencarian (Esc)"
                className="absolute right-2 lg:right-14 text-ink-400 hover:text-white cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
            <kbd className="hidden lg:flex absolute right-2 items-center gap-1 text-[9px] text-ink-400 border border-ink-700 rounded px-1 py-0.5 pointer-events-none">
              <CornerDownLeft size={9} /> {badgeLabel}
            </kbd>
          </div>
        </>
      ) : null}

      <div className="ml-auto flex items-center gap-1.5 md:gap-2 shrink-0">
        {availableUpdate && (
          <button
            type="button"
            onClick={() => {
              setSettingsTab('data')
              setIsSettingsOpen(true)
            }}
            title={`Update v${availableUpdate.version} tersedia — klik untuk memasang`}
            className="h-8 px-2.5 shrink-0 rounded-lg border border-brand-500/40 bg-brand-500/15 hover:bg-brand-500/25 text-brand-400 text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowDownToLine size={13} />
            <span className="hidden md:inline">Update v{availableUpdate.version}</span>
          </button>
        )}

        <button
          onClick={handleToggleFullscreen}
          title={isFullscreen ? 'Mode Jendela (F11)' : 'Layar Penuh (F11)'}
          className="h-8 w-8 shrink-0 rounded-lg border border-ink-800 bg-ink-950 hover:bg-ink-900 text-ink-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>

        <button
          onClick={() => {
            setSettingsTab('general')
            setIsSettingsOpen(true)
          }}
          title="Pengaturan"
          className="h-8 w-8 shrink-0 rounded-lg border border-ink-800 bg-ink-950 hover:bg-ink-900 text-ink-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Settings size={15} />
        </button>

        <OutputButton />
      </div>

      {isSettingsOpen && (
        <SettingsModal
          key={settingsTab}
          isOpen
          onClose={() => setIsSettingsOpen(false)}
          initialTab={settingsTab}
          availableUpdate={availableUpdate}
          onUpdateFound={setAvailableUpdate}
        />
      )}
    </header>
  )
}
