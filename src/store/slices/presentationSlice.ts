import type { StateCreator } from 'zustand'
import type { AppState, PresentationSlice, PlaylistItem } from '../types'
import type { PresentationDeck } from '../../types/presentation'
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
    const removedDeck = get().presentations.find((d) => d.id === id)
    if (removedDeck) {
      get().syncDeckChanges({ ...removedDeck, slides: [], slideCount: 0 })
    }
    const list = get().presentations.filter((d) => d.id !== id)
    const nextActive = get().activeDeckId === id ? (list[0]?.id ?? null) : get().activeDeckId
    set({ presentations: list, activeDeckId: nextActive })
    await presentationStore.save(list)
    await presentationStore.deleteDeck(id)
  },

  async deleteDeckSlide(deckId, slideId) {
    const decks = get().presentations
    const deck = decks.find((d) => d.id === deckId)
    if (!deck) return

    const removed = deck.slides.find((s) => s.id === slideId)
    if (!removed) return

    if (deck.slides.length <= 1) {
      await get().deleteDeck(deckId)
      return
    }

    const nextSlides = deck.slides
      .filter((s) => s.id !== slideId)
      .map((s, i) => ({ ...s, index: i }))

    const updatedDeck: PresentationDeck = {
      ...deck,
      slides: nextSlides,
      slideCount: nextSlides.length,
    }

    const list = decks.map((d) => (d.id === deckId ? updatedDeck : d))
    set({ presentations: list })
    await presentationStore.save(list)
    await presentationStore.deleteSlideFile(
      deckId,
      removed.imagePath ?? (removed.imageUrl.startsWith('blob:') ? removed.imageUrl : undefined),
    )
    get().syncDeckChanges(updatedDeck)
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
