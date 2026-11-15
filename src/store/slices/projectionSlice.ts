import type { StateCreator } from 'zustand'
import type { AppState, ProjectionSlice, PlaylistItem } from '../types'
import type { ProjectionState } from '../../types/projection'
import { formatRange } from '../../types/bible'
import { projectionChannel, outputWindow, defaultMonitor } from '../../services/projection'
import { isTauri } from '../../services/platform'
import { nextId, cloneTheme } from '../utils'

export const createProjectionSlice: StateCreator<AppState, [], [], ProjectionSlice> = (set, get) => ({
  mode: 'logo',
  liveVerses: [],
  liveSlide: null,
  liveSongSlides: [],
  activeLiveSlideIndex: -1,
  liveBackgroundOverride: null,
  revision: 0,
  outputOpen: false,
  isDesktop: isTauri(),
  monitors: [],
  selectedMonitorId: null,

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
    const { liveSongSlides, songs, activeSongId, presentations, activeDeckId, presentationSubTab } = get()
    let slides = liveSongSlides
    if (slides.length === 0) {
      if (presentationSubTab === 'presentations') {
        const deck = presentations.find((d) => d.id === activeDeckId)
        if (deck) {
          slides = deck.slides.map((s, idx) => ({
            kind: 'presentation',
            lines: [],
            imageUrl: s.imageUrl,
            imagePath: s.imagePath,
            badge: s.badge ?? `Slide ${idx + 1}`,
            reference: deck.title,
            slideProgress: `${idx + 1} / ${deck.slides.length}`,
          }))
        }
      } else {
        const activeSong = songs.find((s) => s.id === activeSongId)
        slides = activeSong?.slides ?? []
      }
    }
    if (index >= 0 && index < slides.length) {
      get().goLiveSlide(slides[index], slides, index)
    }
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
    const { liveSlide, liveSongSlides, activeLiveSlideIndex, liveVerses, chapterVerses } = get()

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
    set({
      monitors,
      selectedMonitorId: stillPresent ? selected : defaultMonitor(monitors)?.id ?? null,
    })
  },

  setSelectedMonitor(id) {
    set({ selectedMonitorId: id })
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

  publish() {
    const { mode, liveVerses, liveSlide, theme, liveBackgroundOverride, revision } = get()
    const activeTheme = liveBackgroundOverride
      ? { ...theme, background: liveBackgroundOverride }
      : theme

    const snapshot: ProjectionState = {
      mode,
      verses: liveVerses,
      slide: liveSlide,
      theme: activeTheme,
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

  clearPlaylist() {
    set({ playlist: [], activePlaylistId: null })
  },
})
