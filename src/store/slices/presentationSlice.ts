import type { StateCreator } from 'zustand'
import type { AppState, PresentationSlice, PlaylistItem } from '../types'
import type { ProjectionSlide } from '../../types/projection'
import { presentationStore } from '../../services/presentation'
import { nextId } from '../utils'

export const createPresentationSlice: StateCreator<AppState, [], [], PresentationSlice> = (set, get) => ({
  presentations: [],
  activeDeckId: null,

  async loadPresentations() {
    const loaded = await presentationStore.load()
    if (loaded) {
      set({ presentations: loaded })
    }
  },

  async saveDeck(deck) {
    const list = [...get().presentations]
    const idx = list.findIndex((d) => d.id === deck.id)
    if (idx >= 0) {
      list[idx] = deck
    } else {
      list.unshift(deck)
    }
    set({ presentations: list, activeDeckId: deck.id, presentationSubTab: 'presentations' })
    await presentationStore.save(list)
  },

  async deleteDeck(id) {
    const list = get().presentations.filter((d) => d.id !== id)
    const nextActive = get().activeDeckId === id ? (list[0]?.id ?? null) : get().activeDeckId
    set({ presentations: list, activeDeckId: nextActive })
    await presentationStore.save(list)
    await presentationStore.deleteDeck(id)
  },

  setActiveDeckId(id) {
    set({ activeDeckId: id })
  },

  addDeckToPlaylist(deck) {
    const state = get()
    const slides: ProjectionSlide[] = deck.slides.map((s, idx) => ({
      kind: 'presentation',
      lines: [],
      imageUrl: s.imageUrl,
      imagePath: s.imagePath,
      badge: s.badge ?? `Slide ${idx + 1}`,
      reference: deck.title,
      slideProgress: `${idx + 1} / ${deck.slides.length}`,
    }))

    const item: PlaylistItem = {
      id: nextId(),
      label: deck.title,
      kind: 'presentation',
      deckId: deck.id,
      artist: `${deck.sourceType.toUpperCase()} · ${deck.slideCount} Slide`,
      slides,
      themeId: state.activeThemeId,
      backgroundOverride: state.liveBackgroundOverride ?? undefined,
    }
    set({ playlist: [...state.playlist, item], panelTab: 'playlist' })
  },
})
