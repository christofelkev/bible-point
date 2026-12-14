import type { StateCreator } from 'zustand'
import type { AppState, ThemeSlice } from '../types'
import type { Background, MediaFolder, Theme } from '../../types/theme'
import { BUILTIN_THEMES } from '../../data/presets'
import { exportPresets, importPresets } from '../../services/presets'
import { importMediaFolderViaDialog } from '../../services/media'
import { cloneTheme } from '../utils'

function mediaDedupKey(bg: Background): string | null {
  if (bg.kind === 'image' || bg.kind === 'video') {
    return bg.path || bg.src || null
  }
  return null
}

function getFolderId(bg: Background): string | undefined {
  return 'folderId' in bg ? bg.folderId : undefined
}

function assignFolderId(bg: Background, folderId: string | undefined): Background {
  if (bg.kind === 'camera') return bg
  if (folderId === undefined) {
    const { folderId: _removed, ...rest } = bg
    return rest as Background
  }
  return { ...bg, folderId }
}

export const createThemeSlice: StateCreator<AppState, [], [], ThemeSlice> = (set, get) => ({
  themes: BUILTIN_THEMES.map(cloneTheme),
  activeThemeId: BUILTIN_THEMES[0].id,
  theme: cloneTheme(BUILTIN_THEMES[0]),
  mediaLibrary: [],
  mediaFolders: [],
  activeMediaFolderId: null,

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

  createMediaFolder(name, linkedPath) {
    const cleanName = name.trim() || 'Folder Baru'
    const id = `mf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const folder: MediaFolder = linkedPath
      ? { id, name: cleanName, linkedPath }
      : { id, name: cleanName }
    set({
      mediaFolders: [...get().mediaFolders, folder],
      activeMediaFolderId: id,
    })
    return id
  },

  renameMediaFolder(id, name) {
    const cleanName = name.trim()
    if (!cleanName) return
    set({
      mediaFolders: get().mediaFolders.map((f) => (f.id === id ? { ...f, name: cleanName } : f)),
    })
  },

  deleteMediaFolder(id) {
    const { mediaFolders, mediaLibrary, activeMediaFolderId } = get()
    set({
      mediaFolders: mediaFolders.filter((f) => f.id !== id),
      mediaLibrary: mediaLibrary.map((bg) =>
        getFolderId(bg) === id ? assignFolderId(bg, undefined) : bg,
      ),
      activeMediaFolderId: activeMediaFolderId === id ? null : activeMediaFolderId,
    })
  },

  setActiveMediaFolderId(id) {
    set({ activeMediaFolderId: id })
  },

  moveMediaAssetToFolder(index, folderId) {
    const { mediaLibrary } = get()
    if (index < 0 || index >= mediaLibrary.length) return
    const next = [...mediaLibrary]
    next[index] = assignFolderId(next[index], folderId)
    set({ mediaLibrary: next })
  },

  async importMediaFolderPath(folderId, folderPath) {
    const resolvedPath =
      folderPath ??
      (folderId ? get().mediaFolders.find((f) => f.id === folderId)?.linkedPath : undefined)

    const result = await importMediaFolderViaDialog(resolvedPath)
    if (!result) return 0

    const targetFolderId = folderId
    const existingKeys = new Set<string>()
    for (const bg of get().mediaLibrary) {
      if (getFolderId(bg) === targetFolderId) {
        const key = mediaDedupKey(bg)
        if (key) existingKeys.add(key)
      }
    }

    const added: Background[] = []
    for (const item of result.items) {
      const key = mediaDedupKey(item)
      if (key && existingKeys.has(key)) continue
      if (key) existingKeys.add(key)
      added.push(assignFolderId(item, targetFolderId))
    }

    if (added.length > 0) {
      set({ mediaLibrary: [...added, ...get().mediaLibrary] })
    }
    return added.length
  },

  async syncSmartMediaFolder(folderId) {
    const folder = get().mediaFolders.find((f) => f.id === folderId)
    if (!folder?.linkedPath) return 0
    return get().importMediaFolderPath(folder.id, folder.linkedPath)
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
