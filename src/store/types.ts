import type { Book, SearchResult, Translation, Verse } from '../types/bible'
import type { Background, Theme, Typography, StageLayout, Overlay, Transition } from '../types/theme'
import type { AppWorkspaceMode, ProjectionMode, ProjectionSlide } from '../types/projection'
import type { InstallProgress, SideloadMeta } from '../services/bible'
import type { MonitorInfo } from '../services/projection'
import type { Song, SongFolder, SongPlaylist } from '../types/song'
import type { PresentationDeck } from '../types/presentation'

export type PlaylistItemKind = 'bible' | 'song' | 'presentation'

export interface PanelSizes {
  left: number
  right: number
  bottom: number
}

export const DEFAULT_PANEL_SIZES: PanelSizes = {
  left: 280,
  right: 320,
  bottom: 160,
}

export const PANEL_CONSTRAINTS = {
  left: { min: 180, max: 480 },
  right: { min: 260, max: 540 },
  bottom: { min: 42, max: 360 },
}

/** Per-item typography override stored on a playlist entry (Ala ProPresenter). */
export interface PlaylistTypographyOverride {
  fontFamily?: string
  fontSrc?: string
  fontPath?: string
  size?: number
}

/** One entry in the unified service order (Scripture, Song, or Presentation). */
export interface PlaylistItem {
  id: string
  label: string
  kind?: PlaylistItemKind
  verses?: Verse[]
  songId?: string
  deckId?: string
  slides?: ProjectionSlide[]
  artist?: string
  /** Theme override; falls back to the active theme when absent. */
  themeId?: string
  backgroundOverride?: Background
  /** Per-item font family and size override; merged on top of the item's theme. */
  typographyOverride?: PlaylistTypographyOverride
}

export type PanelTab = 'design' | 'playlist' | 'library'

export interface BibleSlice {
  translations: Translation[]
  activeTranslationId: string
  books: Book[]
  activeBookId: string
  activeChapter: number
  chapterVerses: Verse[]
  loadingChapter: boolean
  selection: number[]
  searchQuery: string
  searchResults: SearchResult[]
  searching: boolean
  installProgress: Record<string, InstallProgress>
  installError: Record<string, string>

  setTranslation: (id: string) => Promise<void>
  openChapter: (bookId: string, chapter: number) => Promise<void>
  stepChapter: (delta: number) => Promise<boolean>
  toggleVerse: (verse: number, extend: boolean) => void
  selectOnly: (verse: number) => void
  clearSelection: () => void
  runSearch: (query: string) => Promise<void>
  clearSearch: () => void
  jumpToReference: (reference: string) => Promise<boolean>
  refreshTranslations: () => Promise<void>
  installTranslation: (id: string) => Promise<void>
  uninstallTranslation: (id: string) => Promise<void>
  dismissInstallError: (id: string) => void
  sideloadTranslation: (file: File, meta: SideloadMeta) => Promise<void>
}

export interface SongSlice {
  songs: Song[]
  activeSongId: string | null
  sectionHotkeys: Record<string, string>
  songFolders: SongFolder[]
  songPlaylists: SongPlaylist[]
  selectedLibraryPlaylistId: string | null
  expandedFolderIds: string[]

  loadSongs: () => Promise<void>
  saveSong: (song: Song) => Promise<void>
  deleteSong: (id: string) => Promise<void>
  setActiveSongId: (id: string | null) => void
  setSectionHotkeys: (hotkeys: Record<string, string>) => void
  loadLibraryTree: () => Promise<void>
  createSongFolder: (name: string) => Promise<string>
  renameSongFolder: (id: string, name: string) => Promise<void>
  deleteSongFolder: (id: string) => Promise<void>
  createSongPlaylist: (name: string, folderId?: string | null) => Promise<string>
  renameSongPlaylist: (id: string, name: string) => Promise<void>
  deleteSongPlaylist: (id: string) => Promise<void>
  addSongsToSongPlaylist: (playlistId: string, songIds: string[]) => Promise<void>
  removeSongFromSongPlaylist: (playlistId: string, songId: string) => Promise<void>
  reorderSongsInSongPlaylist: (playlistId: string, songIds: string[]) => Promise<void>
  setSelectedLibraryPlaylistId: (id: string | null) => void
  toggleFolderExpanded: (folderId: string) => void
}

export interface PresentationSlice {
  presentations: PresentationDeck[]
  activeDeckId: string | null

  loadPresentations: () => Promise<void>
  saveDeck: (deck: PresentationDeck) => Promise<void>
  deleteDeck: (deckId: string) => Promise<void>
  setActiveDeckId: (id: string | null) => void
  addDeckToPlaylist: (deck: PresentationDeck) => void
}

export interface ThemeSlice {
  themes: Theme[]
  activeThemeId: string
  theme: Theme
  mediaLibrary: Background[]

  applyTheme: (id: string) => void
  patchTheme: (patch: Partial<Theme>) => void
  patchTypography: (patch: Partial<Typography>) => void
  patchLayout: (patch: Partial<StageLayout>) => void
  patchOverlay: (patch: Partial<Overlay>) => void
  patchTransition: (patch: Partial<Transition>) => void
  setBackground: (background: Background) => void
  setLiveBackgroundOverride: (background: Background | null) => void
  setVideoPlayback: (patch: { paused?: boolean; loop?: boolean; seekTime?: number }) => void
  addMediaAsset: (background: Background) => void
  removeMediaAsset: (index: number) => void
  saveThemeAsPreset: (name: string) => void
  deleteTheme: (id: string) => void
  exportThemePresets: () => Promise<string | null>
  importThemePresets: () => Promise<{ added: number; skipped: number } | null>
}

export interface ProjectionSlice {
  mode: ProjectionMode
  liveVerses: Verse[]
  liveSlide: ProjectionSlide | null
  liveSongSlides: ProjectionSlide[]
  activeLiveSlideIndex: number
  liveBackgroundOverride: Background | null
  revision: number
  outputOpen: boolean
  isDesktop: boolean
  monitors: MonitorInfo[]
  selectedMonitorId: string | null
  playlist: PlaylistItem[]
  activePlaylistId: string | null

  goLive: (verses?: Verse[]) => void
  goLiveSlide: (slide: ProjectionSlide, allSlides?: ProjectionSlide[], index?: number) => void
  setMode: (mode: ProjectionMode) => void
  stepLive: (delta: number) => Promise<void>
  jumpToSlideIndex: (index: number) => void
  jumpToSection: (query: string) => void
  publish: () => void
  refreshMonitors: () => Promise<void>
  setSelectedMonitor: (id: string) => void
  openOutput: () => Promise<void>
  closeOutput: () => Promise<void>
  addToPlaylist: (verses?: Verse[]) => void
  addSongToPlaylist: (song: Song) => void
  removeFromPlaylist: (id: string) => void
  movePlaylistItem: (id: string, delta: number) => void
  projectPlaylistItem: (id: string) => void
  updatePlaylistItemTypography: (id: string, patch: PlaylistTypographyOverride) => void
  resetPlaylistItemTypography: (id: string) => void
  syncSongChanges: (song: Song, prevSlides?: ProjectionSlide[]) => void
  clearPlaylist: () => void
}

export interface LayoutSlice {
  workspaceMode: AppWorkspaceMode
  presentationSubTab: 'songs' | 'presentations'
  panelTab: PanelTab
  panelSizes: PanelSizes

  setWorkspaceMode: (mode: AppWorkspaceMode) => void
  setPresentationSubTab: (tab: 'songs' | 'presentations') => void
  setPanelTab: (tab: PanelTab) => void
  setPanelSize: (panel: 'left' | 'right' | 'bottom', size: number) => void
  adjustPanelSize: (panel: 'left' | 'right' | 'bottom', delta: number) => void
  resetPanelSize: (panel: 'left' | 'right' | 'bottom') => void
}

export type AppState = BibleSlice &
  SongSlice &
  PresentationSlice &
  ThemeSlice &
  ProjectionSlice &
  LayoutSlice & {
    init: () => Promise<void>
  }
