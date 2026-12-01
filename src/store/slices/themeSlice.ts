import type { StateCreator } from 'zustand'
import type { AppState, ThemeSlice } from '../types'
import type { Theme } from '../../types/theme'
import { BUILTIN_THEMES } from '../../data/presets'
import { exportPresets, importPresets } from '../../services/presets'
import { cloneTheme } from '../utils'

export const createThemeSlice: StateCreator<AppState, [], [], ThemeSlice> = (set, get) => ({
  themes: BUILTIN_THEMES.map(cloneTheme),
  activeThemeId: BUILTIN_THEMES[0].id,
  theme: cloneTheme(BUILTIN_THEMES[0]),
  mediaLibrary: [],

  applyTheme(id) {
    const preset = get().themes.find((t) => t.id === id)
    if (!preset) return
    set({ activeThemeId: id, theme: cloneTheme(preset) })
    get().publish()
  },

  patchTheme(patch) {
    set({ theme: { ...get().theme, ...patch } })
    get().publish()
  },

  patchTypography(patch) {
    const { theme } = get()
    set({ theme: { ...theme, typography: { ...theme.typography, ...patch } } })
    get().publish()
  },

  patchLayout(patch) {
    const { theme } = get()
    set({ theme: { ...theme, layout: { ...theme.layout, ...patch } } })
    get().publish()
  },

  patchOverlay(patch) {
    const { theme } = get()
    set({ theme: { ...theme, overlay: { ...theme.overlay, ...patch } } })
    get().publish()
  },

  patchTransition(patch) {
    const { theme } = get()
    set({ theme: { ...theme, transition: { ...theme.transition, ...patch } } })
    get().publish()
  },

  setBackground(background) {
    const { theme } = get()
    set({ theme: { ...theme, background }, liveBackgroundOverride: null })
    get().publish()
  },

  setLiveBackgroundOverride(background) {
    set({ liveBackgroundOverride: background })
    get().publish()
  },

  setVideoPlayback(patch) {
    const override = get().liveBackgroundOverride
    if (override && override.kind === 'video') {
      set({ liveBackgroundOverride: { ...override, ...patch } })
      get().publish()
      return
    }

    const currentBg = get().theme.background
    if (currentBg.kind === 'video') {
      set((s) => ({
        theme: {
          ...s.theme,
          background: { ...currentBg, ...patch },
        },
      }))
      get().publish()
    }
  },

  addMediaAsset(background) {
    const { mediaLibrary } = get()
    set({ mediaLibrary: [background, ...mediaLibrary] })
  },

  removeMediaAsset(index) {
    const { mediaLibrary } = get()
    const next = [...mediaLibrary]
    next.splice(index, 1)
    set({ mediaLibrary: next })
  },

  saveThemeAsPreset(name) {
    const { theme, themes } = get()
    const custom: Theme = {
      ...cloneTheme(theme),
      id: `custom-${Date.now()}`,
      name,
      builtin: false,
    }
    set({ themes: [...themes, custom], activeThemeId: custom.id })
  },

  deleteTheme(id) {
    const { themes, activeThemeId } = get()
    const remaining = themes.filter((t) => t.id !== id)
    const nextActive = activeThemeId === id ? remaining[0].id : activeThemeId
    const nextTheme =
      activeThemeId === id
        ? cloneTheme(remaining[0])
        : get().theme

    set({ themes: remaining, activeThemeId: nextActive, theme: nextTheme })
    get().publish()
  },

  async exportThemePresets() {
    return exportPresets(get().themes)
  },

  async importThemePresets() {
    const result = await importPresets()
    if (!result) return null

    // Imported presets are added, never merged over existing ones: an operator
    // who imports a colleague's file should not silently lose their own work.
    // Colliding ids are re-minted so both copies survive.
    const existing = new Set(get().themes.map((t) => t.id))
    const added = result.themes.map((theme, i) => ({
      ...theme,
      id: existing.has(theme.id) ? `imported-${Date.now()}-${i}` : theme.id,
      name: existing.has(theme.id) ? `${theme.name} (impor)` : theme.name,
    }))

    set({ themes: [...get().themes, ...added] })
    return { added: added.length, skipped: result.skipped }
  },
})
