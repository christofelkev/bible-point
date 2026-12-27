import type { Book, SearchResult, Translation, Verse } from '../types/bible'
import type { Background, MediaFolder, Theme, Typography, StageLayout, Overlay, Transition } from '../types/theme'
import type {
  AppWorkspaceMode,
  CountdownConfig,
  CountdownSnapshot,
  ProjectionMode,
  ProjectionSlide,
  StageDisplayConfig,
} from '../types/projection'
import type { InstallProgress, ParsedReference, SideloadMeta } from '../services/bible'
import type { MonitorInfo } from '../services/projection'
import type { Song, SongFolder, SongPlaylist, TypographyQuickOverride } from '../types/song'
import type { PresentationDeck } from '../types/presentation'

export type PlaylistItemKind = 'bible' | 'song' | 'presentation'

export interface PanelSizes {
  left: number
  right: number
  bottom: number
}

export interface PanelCollapsed {
  left: boolean
  right: boolean
  bottom: boolean
}

export const DEFAULT_PANEL_SIZES: PanelSizes = {
  left: 280,
  right: 320,
  bottom: 160,
}

export const DEFAULT_PANEL_COLLAPSED: PanelCollapsed = {
  left: false,
  right: false,
  bottom: false,
}

export const PANEL_CONSTRAINTS = {
  left: { min: 160, max: 480, collapseThreshold: 105 },
  right: { min: 220, max: 540, collapseThreshold: 140 },
  bottom: { min: 42, max: 360, collapseThreshold: 24 },
}

export const MIN_CENTER_WIDTH = 280

/** Per-item typography override stored on a playlist entry (Ala ProPresenter). */
export type PlaylistTypographyOverride = TypographyQuickOverride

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
  /** Per-item font, size, uppercase, and placement override; merged on top of the item's theme. */
  typographyOverride?: PlaylistTypographyOverride
}

export type PanelTab = 'design' | 'playlist' | 'library' | 'timer'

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
  searchBookMatches: Book[]
  searchReference: ParsedReference | null
  searchReferencePreview: Verse[]
  searchResults: SearchResult[]
  searching: boolean
  scrollToVerse: number | null
  installProgress: Record<string, InstallProgress>
  installError: Record<string, string>

  setTranslation: (id: string) => Promise<void>
  openChapter: (bookId: string, chapter: number, focusVerse?: number) => Promise<void>
  clearScrollToVerse: () => void
  stepChapter: (delta: number) => Promise<boolean>
  toggleVerse: (verse: number, extend: boolean) => void
  selectOnly: (verse: number) => void
  clearSelection: () => void
  setSearchPreview: (query: string) => void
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
  updateSongTypography: (songId: string, patch: TypographyQuickOverride) => Promise<void>
  resetSongTypography: (songId: string) => Promise<void>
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
  deleteDeckSlide: (deckId: string, slideId: string) => Promise<void>
  setActiveDeckId: (id: string | null) => void
  addDeckToPlaylist: (deck: PresentationDeck) => void
}

export interface ThemeSlice {
  themes: Theme[]
  activeThemeId: string
  theme: Theme
  mediaLibrary: Background[]
  mediaFolders: MediaFolder[]
  activeMediaFolderId: string | null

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
  createMediaFolder: (name: string, linkedPath?: string) => string
  renameMediaFolder: (id: string, name: string) => void
  deleteMediaFolder: (id: string) => void
  setActiveMediaFolderId: (id: string | null) => void
  moveMediaAssetToFolder: (index: number, folderId: string | undefined) => void
  importMediaFolderPath: (folderId?: string, folderPath?: string) => Promise<number>
  syncSmartMediaFolder: (folderId: string) => Promise<number>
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
  stageOpen: boolean
  isDesktop: boolean
  monitors: MonitorInfo[]
  selectedMonitorId: string | null
  stageMonitorId: string | null
  stageDisplay: StageDisplayConfig
  countdown: CountdownSnapshot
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
  setStageMonitor: (id: string) => void
  openOutput: () => Promise<void>
  closeOutput: () => Promise<void>
  openStage: () => Promise<void>
  closeStage: () => Promise<void>
  patchStageDisplay: (patch: Partial<StageDisplayConfig>) => void
  patchCountdownConfig: (patch: Partial<CountdownConfig>) => void
  startCountdown: () => void
  pauseCountdown: () => void
  resetCountdown: () => void
  adjustCountdownMs: (deltaMs: number) => void
  addToPlaylist: (verses?: Verse[]) => void
  addSongToPlaylist: (song: Song) => void
  removeFromPlaylist: (id: string) => void
  movePlaylistItem: (id: string, delta: number) => void
  projectPlaylistItem: (id: string) => void
  updatePlaylistItemTypography: (id: string, patch: PlaylistTypographyOverride) => void
  resetPlaylistItemTypography: (id: string) => void
  syncSongChanges: (song: Song, prevSlides?: ProjectionSlide[]) => void
  syncDeckChanges: (deck: PresentationDeck) => void
  clearPlaylist: () => void
}

export interface LayoutSlice {
  workspaceMode: AppWorkspaceMode
  presentationSubTab: 'songs' | 'presentations'
  panelTab: PanelTab
  panelSizes: PanelSizes
  panelCollapsed: PanelCollapsed
  uiZoom: number
  startFullscreen: boolean
  showSafeArea: boolean

  setWorkspaceMode: (mode: AppWorkspaceMode) => void
  setPresentationSubTab: (tab: 'songs' | 'presentations') => void
  setPanelTab: (tab: PanelTab) => void
  setPanelSize: (panel: 'left' | 'right' | 'bottom', size: number) => void
  adjustPanelSize: (panel: 'left' | 'right' | 'bottom', delta: number) => void
  resetPanelSize: (panel: 'left' | 'right' | 'bottom') => void
  resetAllPanels: () => void
  togglePanelCollapse: (panel: 'left' | 'right' | 'bottom') => void
  setPanelCollapsed: (panel: 'left' | 'right' | 'bottom', collapsed: boolean) => void
  clampPanelsToViewport: (viewportWidth: number) => void
  setUiZoom: (zoom: number) => void
  adjustUiZoom: (delta: number) => void
  setStartFullscreen: (enabled: boolean) => void
  setShowSafeArea: (visible: boolean) => void
}

export type AppState = BibleSlice &
  SongSlice &
  PresentationSlice &
  ThemeSlice &
  ProjectionSlice &
  LayoutSlice & {
    init: () => Promise<void>
  }
