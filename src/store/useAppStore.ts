import { create } from 'zustand'
import type { AppState } from './types'
import { createBibleSlice } from './slices/bibleSlice'
import { createSongSlice } from './slices/songSlice'
import { createPresentationSlice } from './slices/presentationSlice'
import { createThemeSlice } from './slices/themeSlice'
import { createProjectionSlice } from './slices/projectionSlice'
import { createLayoutSlice } from './slices/layoutSlice'
import { bibleSource } from '../services/bible'
import { projectionChannel, outputWindow } from '../services/projection'
import { BUILTIN_THEMES } from '../data/presets'
import { settingsStore } from '../services/settings'
import { rehydrateTheme, pruneUnusedAssets, rehydrateBackground } from '../services/media'
import { songStore } from '../services/songs'
import { DEFAULT_SONGS } from '../data/defaultSongs'
import { presentationStore } from '../services/presentation'
import { DEFAULT_SECTION_HOTKEYS } from '../data/songHotkeys'
import { DEFAULT_PANEL_SIZES, DEFAULT_PANEL_COLLAPSED } from './types'
import { DEFAULT_COUNTDOWN_CONFIG, DEFAULT_STAGE_DISPLAY_CONFIG } from '../types/projection'
import { computeInitialDurationMs } from '../components/stage/countdownMath'
import { cloneTheme, setIdCounter } from './utils'
import { clampUiZoom, isTauri, setAppFullscreen, setAppUiZoom } from '../services/platform'
import type { Theme } from '../types/theme'

export * from './types'

export const useAppStore = create<AppState>()((set, get, api) => ({
  ...createBibleSlice(set, get, api),
  ...createSongSlice(set, get, api),
  ...createPresentationSlice(set, get, api),
  ...createThemeSlice(set, get, api),
  ...createProjectionSlice(set, get, api),
  ...createLayoutSlice(set, get, api),

  async init() {
    bibleSource.onInstallProgress((progress) => {
      set({ installProgress: { ...get().installProgress, [progress.translationId]: progress } })
    })

    // Restore preferences before anything reads them, so the first render is
    // already the operator's setup rather than defaults that flash and change.
    const saved = await settingsStore.load()
    if (saved) {
      // A stored file's URL is only valid for the run that made it, so every
      // restored theme has its background and custom font resolved again from
      // their stored paths — or dropped if they cannot be recovered.
      const [theme, ...customThemes] = await Promise.all(
        [saved.theme, ...saved.customThemes].map(rehydrateTheme),
      )
      const mediaLibrary = await Promise.all(
        (saved.mediaLibrary ?? []).map(rehydrateBackground),
      )

      const restoredCountdownConfig = {
        ...DEFAULT_COUNTDOWN_CONFIG,
        ...(saved.countdownConfig ?? {}),
      }

      set({
        // Built-ins always come from code; saved presets are appended. A saved
        // preset that shares an id with a built-in would be a bug, not a case
        // to support, so ids are left as they are.
        themes: [...BUILTIN_THEMES.map(cloneTheme), ...customThemes],
        activeThemeId: saved.activeThemeId,
        theme,
        playlist: saved.playlist,
        activeBookId: saved.activeBookId,
        activeChapter: saved.activeChapter,
        selectedMonitorId: saved.selectedMonitorId,
        stageMonitorId: saved.stageMonitorId ?? null,
        stageDisplay: {
          ...DEFAULT_STAGE_DISPLAY_CONFIG,
          ...(saved.stageDisplay ?? {}),
        },
        // Always reopen idle so a countdown never auto-fires on Sunday morning.
        countdown: {
          status: 'idle',
          targetEpochMs: null,
          remainingMs: computeInitialDurationMs(restoredCountdownConfig),
          config: restoredCountdownConfig,
        },
        workspaceMode: saved.workspaceMode ?? 'bible',
        mediaLibrary,
        mediaFolders: saved.mediaFolders ?? [],
        sectionHotkeys: saved.sectionHotkeys ?? DEFAULT_SECTION_HOTKEYS,
        panelSizes: {
          ...DEFAULT_PANEL_SIZES,
          ...(saved.panelSizes ?? {}),
        },
        panelCollapsed: {
          ...DEFAULT_PANEL_COLLAPSED,
          ...(saved.panelCollapsed ?? {}),
        },
        uiZoom: clampUiZoom(saved.uiZoom ?? 1),
        startFullscreen: saved.startFullscreen ?? true,
        showSafeArea: saved.showSafeArea ?? true,
      })

      const restoredZoom = clampUiZoom(saved.uiZoom ?? 1)
      if (restoredZoom !== 1) {
        void setAppUiZoom(restoredZoom)
      }
      if (isTauri() && saved.startFullscreen === false) {
        void setAppFullscreen(false)
      }

      // Playlist ids must not collide with ids minted later this session.
      setIdCounter(saved.playlist.length)
    }

    const translations = await bibleSource.listTranslations()
    set({ translations })

    // Reopen the translation that was in use, but only if it is still
    // installed — it may have been removed since, or the settings file may have
    // come from a different machine.
    const installed = translations.filter((t) => t.installed)
    const remembered = installed.find((t) => t.id === saved?.activeTranslationId)
    const target = remembered ?? installed[0]

    // A fresh desktop install has no packs yet. Leave the reader empty and let
    // the UI point the operator at the Bible Manager rather than crashing on a
    // translation that does not exist.
    if (target) {
      await get().setTranslation(target.id)
    } else {
      set({ activeTranslationId: '', books: [], chapterVerses: [], panelTab: 'library' })
    }

    // The output window may open at any time; answer its sync request with the
    // current snapshot so it never sits blank waiting for the next action.
    projectionChannel.onSyncRequest(() => get().publish())
    projectionChannel.onControlCommand?.((cmd) => {
      const { stepLive, setMode, mode } = get()
      if (cmd === 'next') void stepLive(1)
      else if (cmd === 'prev') void stepLive(-1)
      else if (cmd === 'black') setMode(mode === 'black' ? 'live' : 'black')
      else if (cmd === 'clear') setMode(mode === 'clear' ? 'live' : 'clear')
    })

    // The window can also be closed from outside the app — the OS close button,
    // or the shell tearing it down. Trust the controller, not our own flag.
    outputWindow.onClosed(() => set({ outputOpen: false }))
    outputWindow.onStageClosed?.(() => set({ stageOpen: false }))

    await get().refreshMonitors()

    // Restore worship songs from persistent storage (or seed initial demo songs).
    const loadedSongs = await songStore.load()
    const songs = loadedSongs && loadedSongs.length > 0 ? loadedSongs : DEFAULT_SONGS
    if (!loadedSongs || loadedSongs.length === 0) {
      void songStore.save(DEFAULT_SONGS)
    }
    set({
      songs,
      activeSongId: songs[0]?.id ?? null,
    })

    // Restore folders and playlists tree
    await get().loadLibraryTree()

    // Restore presentations from persistent storage
    const loadedDecks = await presentationStore.load()
    const presentations = loadedDecks ?? []
    set({
      presentations,
      activeDeckId: presentations[0]?.id ?? null,
    })

    // Files the operator tried and moved on from would otherwise pile up
    // forever. Runs after hydration so every live reference is already known.
    const mediaThemes: Theme[] = get().mediaLibrary.map((bg) => ({
      ...get().theme,
      background: bg,
    }))
    void pruneUnusedAssets([get().theme, ...get().themes, ...mediaThemes])
  },
}))
