import type { StateCreator } from 'zustand'
import type { AppState, ProjectionSlice, PlaylistItem, PlaylistTypographyOverride } from '../types'
import {
  DEFAULT_COUNTDOWN_CONFIG,
  DEFAULT_STAGE_DISPLAY_CONFIG,
  type ProjectionSlide,
  type ProjectionState,
} from '../../types/projection'
import { computeInitialDurationMs, resolveRemainingMs } from '../../components/stage/countdownMath'
import { formatRange } from '../../types/bible'
import { projectionChannel, outputWindow, defaultMonitor } from '../../services/projection'
import { isTauri } from '../../services/platform'
import { nextId, cloneTheme, resolveEffectiveTheme } from '../utils'

function resolveWorkspaceSlides(state: AppState): ProjectionSlide[] {
  if (state.presentationSubTab === 'presentations') {
    const deck =
      state.presentations.find((d) => d.id === state.activeDeckId) ?? state.presentations[0]
    if (!deck) return []
    return deck.slides.map((s, idx) => ({
      kind: 'presentation',
      lines: [],
      imageUrl: s.imageUrl,
      imagePath: s.imagePath,
      badge: s.badge ?? `Slide ${idx + 1}`,
      reference: deck.title,
      slideProgress: `${idx + 1} / ${deck.slides.length}`,
    }))
  }
  const activeSong = state.songs.find((s) => s.id === state.activeSongId) ?? state.songs[0]
  return activeSong?.slides ?? []
}

export const createProjectionSlice: StateCreator<AppState, [], [], ProjectionSlice> = (set, get) => ({
  mode: 'logo',
  liveVerses: [],
  liveSlide: null,
  liveSongSlides: [],
  activeLiveSlideIndex: -1,
  liveBackgroundOverride: null,
  revision: 0,
  outputOpen: false,
  stageOpen: false,
  isDesktop: isTauri(),
  monitors: [],
  selectedMonitorId: null,
  stageMonitorId: null,
  stageDisplay: { ...DEFAULT_STAGE_DISPLAY_CONFIG },
  countdown: {
    status: 'idle',
    targetEpochMs: null,
    remainingMs: DEFAULT_COUNTDOWN_CONFIG.durationSeconds * 1000,
    config: { ...DEFAULT_COUNTDOWN_CONFIG },
  },

  playlist: [],
  activePlaylistId: null,

  goLive(verses) {
    const state = get()
    const chosen =
      verses ??
      state.chapterVerses.filter((v) => state.selection.includes(v.verse))

    if (chosen.length === 0) return

    set({
      liveVerses: chosen,
      liveSlide: null,
      mode: 'live',
      revision: state.revision + 1,
      activePlaylistId: null,
    })
    get().publish()
  },

  goLiveSlide(slide, allSlides, index) {
    const state = get()
    const slides = allSlides ?? (state.liveSongSlides.length > 0 ? state.liveSongSlides : [slide])
    const slideIdx =
      index !== undefined
        ? index
        : slides.findIndex(
            (s) =>
              s === slide ||
              (s.imageUrl && s.imageUrl === slide.imageUrl) ||
              (s.badge === slide.badge && s.lines.join() === slide.lines.join()),
          )

    set({
      liveSlide: slide,
      liveVerses: [],
      liveSongSlides: slides,
      activeLiveSlideIndex: slideIdx >= 0 ? slideIdx : 0,
      mode: 'live',
      revision: state.revision + 1,
      activePlaylistId: null,
    })
    get().publish()
  },

  jumpToSlideIndex(index) {
    const state = get()
    const slides =
      state.liveSongSlides.length > 0 ? state.liveSongSlides : resolveWorkspaceSlides(state)
    if (slides.length === 0 || index < 0) return
    const clampedIndex = Math.min(index, slides.length - 1)
    get().goLiveSlide(slides[clampedIndex], slides, clampedIndex)
  },

  jumpToSection(query) {
    const { liveSongSlides, songs, activeSongId } = get()
    const activeSong = songs.find((s) => s.id === activeSongId)
    const slides = liveSongSlides.length > 0 ? liveSongSlides : (activeSong?.slides ?? [])
    const q = query.toLowerCase()
    const foundIdx = slides.findIndex((s) => s.badge?.toLowerCase().includes(q))
    if (foundIdx >= 0) {
      get().goLiveSlide(slides[foundIdx], slides, foundIdx)
    }
  },

  setMode(mode) {
    set({ mode, revision: get().revision + 1 })
    get().publish()
  },

  async stepLive(delta) {
    const state = get()
    const {
      liveSlide,
      liveSongSlides,
      activeLiveSlideIndex,
      liveVerses,
      chapterVerses,
      workspaceMode,
    } = state

    // 1. If currently projecting a song or presentation slide, step within the slides
    if (liveSlide != null && liveSongSlides.length > 0) {
      const target = activeLiveSlideIndex + delta
      if (target >= 0 && target < liveSongSlides.length) {
        const nextSlide = liveSongSlides[target]
        set({
          liveSlide: nextSlide,
          activeLiveSlideIndex: target,
          mode: 'live',
          revision: get().revision + 1,
        })
        get().publish()
      }
      return
    }

    // 1b. In Live workspace with no slide projected yet, start the active deck/song on pointer click
    if (workspaceMode === 'live' && (liveSlide == null || liveSongSlides.length === 0)) {
      const slides = resolveWorkspaceSlides(state)
      if (slides.length > 0) {
        const startIndex = delta < 0 ? slides.length - 1 : 0
        get().goLiveSlide(slides[startIndex], slides, startIndex)
        return
      }
    }

    // 2. Otherwise step through Bible verses
    if (liveVerses.length === 0) return

    // Step by the size of the current block, keeping multi-verse slides intact.
    const size = liveVerses.length
    const targetStart = liveVerses[0].verse + delta * size

    let next = chapterVerses.filter(
      (v) => v.verse >= targetStart && v.verse < targetStart + size,
    )

    if (next.length === 0) {
      const bookId = get().activeBookId
      const chapter = get().activeChapter
      if (!(await get().stepChapter(delta))) return

      const fresh = get().chapterVerses
      next = delta > 0 ? fresh.slice(0, size) : fresh.slice(-size)

      if (next.length === 0) {
        await get().openChapter(bookId, chapter)
        return
      }
    }

    set({
      liveVerses: next,
      liveSlide: null,
      selection: next.map((v) => v.verse),
      mode: 'live',
      revision: get().revision + 1,
    })
    get().publish()
  },

  async refreshMonitors() {
    const monitors = await outputWindow.listMonitors()
    const selected = get().selectedMonitorId
    // Keep the operator's choice if that display is still attached; otherwise
    // fall back to the projector guess so unplugging a screen is not fatal.
    const stillPresent = selected != null && monitors.some((m) => m.id === selected)
    const nextSelected = stillPresent ? selected : defaultMonitor(monitors)?.id ?? null

    const selectedStage = get().stageMonitorId
    const stageStillPresent = selectedStage != null && monitors.some((m) => m.id === selectedStage)
    const fallbackStage =
      monitors.find((m) => !m.isPrimary && m.id !== nextSelected) ??
      defaultMonitor(monitors) ??
      null

    set({
      monitors,
      selectedMonitorId: nextSelected,
      stageMonitorId: stageStillPresent ? selectedStage : fallbackStage?.id ?? null,
    })
  },

  setSelectedMonitor(id) {
    set({ selectedMonitorId: id })
  },

  setStageMonitor(id) {
    set({ stageMonitorId: id })
  },

  async openOutput() {
    await get().refreshMonitors()
    const opened = await outputWindow.open(get().selectedMonitorId ?? undefined)
    set({ outputOpen: opened })
    if (opened) get().publish()
  },

  async closeOutput() {
    await outputWindow.close()
    set({ outputOpen: false })
  },

  async openStage() {
    await get().refreshMonitors()
    const opened = await outputWindow.openStage(get().stageMonitorId ?? undefined)
    set({ stageOpen: opened })
    if (opened) get().publish()
  },

  async closeStage() {
    await outputWindow.closeStage()
    set({ stageOpen: false })
  },

  patchStageDisplay(patch) {
    set({ stageDisplay: { ...get().stageDisplay, ...patch } })
    get().publish()
  },

  patchCountdownConfig(patch) {
    const prev = get().countdown
    const nextConfig = { ...prev.config, ...patch }
    const timingChanged =
      (patch.mode !== undefined && patch.mode !== prev.config.mode) ||
      (patch.durationSeconds !== undefined && patch.durationSeconds !== prev.config.durationSeconds) ||
      (patch.targetTime !== undefined && patch.targetTime !== prev.config.targetTime)

    // Editing duration/target while idle updates the previewed starting time
    // immediately without forcing a running timer to jump unexpectedly.
    const nextRemainingMs =
      prev.status === 'idle' && timingChanged
        ? computeInitialDurationMs(nextConfig)
        : prev.remainingMs

    set({
      countdown: {
        ...prev,
        config: nextConfig,
        remainingMs: nextRemainingMs,
      },
    })
    get().publish()
  },

  startCountdown() {
    const prev = get().countdown
    const now = Date.now()
    const remainingMs =
      prev.status === 'paused' ? prev.remainingMs : computeInitialDurationMs(prev.config, now)
    set({
      countdown: {
        ...prev,
        status: 'running',
        remainingMs,
        targetEpochMs: now + remainingMs,
      },
    })
    get().publish()
  },

  pauseCountdown() {
    const prev = get().countdown
    if (prev.status !== 'running') return
    const remainingMs = resolveRemainingMs(prev, Date.now())
    set({
      countdown: {
        ...prev,
        status: 'paused',
        targetEpochMs: null,
        remainingMs,
      },
    })
    get().publish()
  },

  resetCountdown() {
    const prev = get().countdown
    set({
      countdown: {
        ...prev,
        status: 'idle',
        targetEpochMs: null,
        remainingMs: computeInitialDurationMs(prev.config),
      },
    })
    get().publish()
  },

  adjustCountdownMs(deltaMs) {
    const prev = get().countdown
    if (prev.status === 'running' && prev.targetEpochMs != null) {
      set({
        countdown: {
          ...prev,
          targetEpochMs: prev.targetEpochMs + deltaMs,
        },
      })
    } else {
      set({
        countdown: {
          ...prev,
          remainingMs: Math.max(0, prev.remainingMs + deltaMs),
        },
      })
    }
    get().publish()
  },

  publish() {
    const {
      mode,
      liveVerses,
      liveSlide,
      liveSongSlides,
      activeLiveSlideIndex,
      chapterVerses,
      theme,
      liveBackgroundOverride,
      playlist,
      activePlaylistId,
      songs,
      activeSongId,
      stageDisplay,
      countdown,
      revision,
    } = get()
    const activeItem = activePlaylistId
      ? playlist.find((item) => item.id === activePlaylistId)
      : undefined
    const activeSongOverride =
      !activeItem && liveSlide?.kind === 'song' && activeSongId
        ? songs.find((s) => s.id === activeSongId)?.typographyOverride
        : undefined
    const activeTheme = resolveEffectiveTheme(
      theme,
      liveBackgroundOverride,
      activeItem?.typographyOverride ?? activeSongOverride,
    )

    let nextSlide: ProjectionSlide | null = null
    let nextLabel: string | undefined

    if (liveSlide && liveSongSlides.length > 0 && activeLiveSlideIndex >= 0) {
      const nextIdx = activeLiveSlideIndex + 1
      if (nextIdx < liveSongSlides.length) {
        nextSlide = liveSongSlides[nextIdx]
      }
    } else if (!liveSlide && liveVerses.length > 0) {
      const lastVerse = liveVerses[liveVerses.length - 1]
      const nextVerse = chapterVerses.find((v) => v.verse === lastVerse.verse + 1)
      if (nextVerse) {
        nextLabel = `${nextVerse.bookName} ${nextVerse.chapter}:${nextVerse.verse} — ${nextVerse.text}`
      }
    }

    const snapshot: ProjectionState = {
      mode,
      verses: liveVerses,
      slide: liveSlide,
      nextSlide,
      nextLabel,
      theme: activeTheme,
      stageDisplay,
      countdown,
      revision,
    }
    projectionChannel.publish(snapshot)
  },

  addToPlaylist(verses) {
    const state = get()
    const chosen =
      verses ?? state.chapterVerses.filter((v) => state.selection.includes(v.verse))
    if (chosen.length === 0) return

    const item: PlaylistItem = {
      id: nextId(),
      label: formatRange(chosen),
      kind: 'bible',
      verses: chosen,
      themeId: state.activeThemeId,
    }
    set({ playlist: [...state.playlist, item], panelTab: 'playlist' })
  },

  addSongToPlaylist(song) {
    const state = get()
    const item: PlaylistItem = {
      id: nextId(),
      label: song.title,
      kind: 'song',
      songId: song.id,
      artist: song.artist,
      slides: song.slides,
      themeId: state.activeThemeId,
      backgroundOverride: state.liveBackgroundOverride ?? undefined,
      ...(song.typographyOverride ? { typographyOverride: { ...song.typographyOverride } } : {}),
    }
    set({ playlist: [...state.playlist, item], panelTab: 'playlist' })
  },

  removeFromPlaylist(id) {
    set({
      playlist: get().playlist.filter((i) => i.id !== id),
      activePlaylistId: get().activePlaylistId === id ? null : get().activePlaylistId,
    })
  },

  movePlaylistItem(id, delta) {
    const list = [...get().playlist]
    const index = list.findIndex((i) => i.id === id)
    const target = index + delta
    if (index === -1 || target < 0 || target >= list.length) return
    const [item] = list.splice(index, 1)
    list.splice(target, 0, item)
    set({ playlist: list })
  },

  projectPlaylistItem(id) {
    const item = get().playlist.find((i) => i.id === id)
    if (!item) return

    if (item.themeId) {
      const preset = get().themes.find((t) => t.id === item.themeId)
      if (preset) set({ activeThemeId: preset.id, theme: cloneTheme(preset) })
    }

    if (item.backgroundOverride !== undefined) {
      set({ liveBackgroundOverride: item.backgroundOverride })
    }

    if (item.kind === 'presentation') {
      const slides = item.slides ?? []
      const firstSlide = slides[0] ?? null
      set({
        workspaceMode: 'live',
        presentationSubTab: 'presentations',
        activeDeckId: item.deckId ?? get().activeDeckId,
        liveSongSlides: slides,
        liveSlide: firstSlide,
        activeLiveSlideIndex: firstSlide ? 0 : -1,
        liveVerses: [],
        mode: 'live',
        revision: get().revision + 1,
        activePlaylistId: id,
      })
      get().publish()
      return
    }

    if (item.kind === 'song' || item.slides) {
      const slides = item.slides ?? []
      const firstSlide = slides[0] ?? null
      set({
        workspaceMode: 'live',
        presentationSubTab: 'songs',
        activeSongId: item.songId ?? get().activeSongId,
        liveSongSlides: slides,
        liveSlide: firstSlide,
        activeLiveSlideIndex: firstSlide ? 0 : -1,
        liveVerses: [],
        mode: 'live',
        revision: get().revision + 1,
        activePlaylistId: id,
      })
      get().publish()
      return
    }

    const verses = item.verses ?? []
    set({
      workspaceMode: 'bible',
      liveVerses: verses,
      liveSlide: null,
      mode: 'live',
      revision: get().revision + 1,
      activePlaylistId: id,
    })
    get().publish()
  },

  updatePlaylistItemTypography(id, patch) {
    const { playlist, activePlaylistId } = get()
    let found = false
    const nextPlaylist = playlist.map((item) => {
      if (item.id !== id) return item
      found = true
      const nextOverride: PlaylistTypographyOverride = {
        ...item.typographyOverride,
        ...patch,
      }
      if ('fontFamily' in patch && patch.fontSrc === undefined) {
        delete nextOverride.fontSrc
        delete nextOverride.fontPath
      }
      return {
        ...item,
        typographyOverride: nextOverride,
      }
    })
    if (!found) return

    set({ playlist: nextPlaylist })
    if (activePlaylistId === id) {
      get().publish()
    }
  },

  resetPlaylistItemTypography(id) {
    const { playlist, activePlaylistId } = get()
    let found = false
    const nextPlaylist = playlist.map((item) => {
      if (item.id !== id || !item.typographyOverride) return item
      found = true
      const { typographyOverride: _removed, ...rest } = item
      return rest
    })
    if (!found) return

    set({ playlist: nextPlaylist })
    if (activePlaylistId === id) {
      get().publish()
    }
  },

  syncSongChanges(song, prevSlides) {
    const {
      playlist,
      activePlaylistId,
      activeSongId,
      mode,
      liveSlide,
      liveSongSlides,
      activeLiveSlideIndex,
    } = get()
    let playlistChanged = false
    const nextPlaylist = playlist.map((item) => {
      if (item.songId !== song.id) return item
      playlistChanged = true
      return {
        ...item,
        label: song.title,
        artist: song.artist,
        slides: song.slides,
      }
    })

    if (playlistChanged) {
      set({ playlist: nextPlaylist })
    }

    const isSongLive = mode === 'live' && liveSlide?.kind === 'song'
    if (!isSongLive || song.slides.length === 0) return

    const activeItemMatches = Boolean(
      activePlaylistId &&
        nextPlaylist.some((item) => item.id === activePlaylistId && item.songId === song.id),
    )
    const workspaceSlidesMatch = Boolean(
      !activePlaylistId &&
        (activeSongId === song.id ||
          (prevSlides &&
            liveSongSlides.length === prevSlides.length &&
            liveSongSlides.every((s, i) => s.lines.join('\n') === prevSlides[i]?.lines.join('\n')))),
    )

    if (activeItemMatches || workspaceSlidesMatch) {
      const idx = Math.min(Math.max(0, activeLiveSlideIndex), song.slides.length - 1)
      const nextSlide = song.slides[idx]
      const activeSlideChanged =
        nextSlide.lines.join('\n') !== liveSlide.lines.join('\n') ||
        nextSlide.badge !== liveSlide.badge

      set({
        liveSongSlides: song.slides,
        liveSlide: nextSlide,
        activeLiveSlideIndex: idx,
        ...(activeSlideChanged ? { revision: get().revision + 1 } : {}),
      })
      get().publish()
    }
  },

  syncDeckChanges(deck) {
    const {
      playlist,
      activePlaylistId,
      activeDeckId,
      mode,
      liveSlide,
      activeLiveSlideIndex,
    } = get()

    const mappedSlides: ProjectionSlide[] = deck.slides.map((s, idx) => ({
      kind: 'presentation',
      lines: [],
      imageUrl: s.imageUrl,
      imagePath: s.imagePath,
      badge: s.badge ?? `Slide ${idx + 1}`,
      reference: deck.title,
      slideProgress: `${idx + 1} / ${deck.slides.length}`,
    }))

    let playlistChanged = false
    const nextPlaylist = playlist.map((item) => {
      if (item.deckId !== deck.id) return item
      playlistChanged = true
      return {
        ...item,
        label: deck.title,
        artist: `${deck.sourceType.toUpperCase()} · ${deck.slideCount} Slide`,
        slides: mappedSlides,
      }
    })

    if (playlistChanged) {
      set({ playlist: nextPlaylist })
    }

    const isPresentationLive = mode === 'live' && liveSlide?.kind === 'presentation'
    if (!isPresentationLive) return

    const activeItemMatches = Boolean(
      activePlaylistId &&
        nextPlaylist.some((item) => item.id === activePlaylistId && item.deckId === deck.id),
    )
    const workspaceDeckMatches = Boolean(!activePlaylistId && activeDeckId === deck.id)

    if (activeItemMatches || workspaceDeckMatches) {
      if (mappedSlides.length === 0) {
        set({
          liveSongSlides: [],
          liveSlide: null,
          activeLiveSlideIndex: -1,
          revision: get().revision + 1,
        })
        get().publish()
        return
      }

      const idx = Math.min(Math.max(0, activeLiveSlideIndex), mappedSlides.length - 1)
      const nextSlide = mappedSlides[idx]
      const activeSlideChanged =
        nextSlide.imageUrl !== liveSlide.imageUrl ||
        nextSlide.badge !== liveSlide.badge

      set({
        liveSongSlides: mappedSlides,
        liveSlide: nextSlide,
        activeLiveSlideIndex: idx,
        ...(activeSlideChanged ? { revision: get().revision + 1 } : {}),
      })
      get().publish()
    }
  },

  clearPlaylist() {
    set({ playlist: [], activePlaylistId: null })
  },
})
