import { useState, useMemo, type CSSProperties } from 'react'
import {
  Music,
  Plus,
  Radio,
  Play,
  Edit3,
  Trash2,
  ListPlus,
  ListMusic,
  Presentation,
  FileText,
  Upload,
  X,
  MoreVertical,
  Pencil,
  Check,
  Copy,
  RotateCcw,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  AlignCenterVertical,
  ArrowDownToLine,
  Type,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import type { ProjectionSlide } from '../../types/projection'
import type { Song, SongPlacementPreset } from '../../types/song'
import type { TextAlign } from '../../types/theme'
import { FONT_OPTIONS, fontStack } from '../../data/presets'
import { SongEditorModal } from './SongEditorModal'
import { MediaBinPanel } from './MediaBinPanel'
import { ImportPresentationModal } from './ImportPresentationModal'
import { SectionContextMenu } from './SectionContextMenu'
import { ResizeHandle } from '../ui/ResizeHandle'
import { Button } from '../ui/button'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { SongPlaylistTree } from './SongPlaylistTree'
import { AddSongsToPlaylistModal } from './AddSongsToPlaylistModal'
import { SongContextMenu } from './SongContextMenu'
import { getGroupColorClasses } from '../../data/songHotkeys'
import { applySectionTag, removeSectionStart, serializeSlidesToRawLyrics } from '../../services/songs/lyricParser'

export function LiveWorkspace() {
  const presentationSubTab = useAppStore((s) => s.presentationSubTab)
  const setPresentationSubTab = useAppStore((s) => s.setPresentationSubTab)

  // Songs store
  const songs = useAppStore((s) => s.songs)
  const activeSongId = useAppStore((s) => s.activeSongId)
  const setActiveSongId = useAppStore((s) => s.setActiveSongId)
  const saveSong = useAppStore((s) => s.saveSong)
  const deleteSong = useAppStore((s) => s.deleteSong)
  const addSongToPlaylist = useAppStore((s) => s.addSongToPlaylist)
  const sectionHotkeys = useAppStore((s) => s.sectionHotkeys)
  const selectedLibraryPlaylistId = useAppStore((s) => s.selectedLibraryPlaylistId)
  const songPlaylists = useAppStore((s) => s.songPlaylists)
  const removeSongFromSongPlaylist = useAppStore((s) => s.removeSongFromSongPlaylist)
  const addSongsToSongPlaylist = useAppStore((s) => s.addSongsToSongPlaylist)
  const createSongPlaylist = useAppStore((s) => s.createSongPlaylist)
  const updateSongTypography = useAppStore((s) => s.updateSongTypography)
  const resetSongTypography = useAppStore((s) => s.resetSongTypography)

  // Presentations store
  const presentations = useAppStore((s) => s.presentations)
  const activeDeckId = useAppStore((s) => s.activeDeckId)
  const setActiveDeckId = useAppStore((s) => s.setActiveDeckId)
  const saveDeck = useAppStore((s) => s.saveDeck)
  const deleteDeck = useAppStore((s) => s.deleteDeck)
  const deleteDeckSlide = useAppStore((s) => s.deleteDeckSlide)
  const addDeckToPlaylist = useAppStore((s) => s.addDeckToPlaylist)

  // Panel resizing & theme store
  const leftWidth = useAppStore((s) => s.panelSizes.left)
  const leftCollapsed = useAppStore((s) => s.panelCollapsed.left)
  const adjustPanelSize = useAppStore((s) => s.adjustPanelSize)
  const resetPanelSize = useAppStore((s) => s.resetPanelSize)
  const togglePanelCollapse = useAppStore((s) => s.togglePanelCollapse)
  const activeTheme = useAppStore((s) => s.theme)

  // Modals & local state
  const [songSearch, setSongSearch] = useState('')
  const [deckSearch, setDeckSearch] = useState('')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingSong, setEditingSong] = useState<Song | null>(null)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [isAddSongsModalOpen, setIsAddSongsModalOpen] = useState(false)
  const [songMenuState, setSongMenuState] = useState<{
    x: number
    y: number
    song: Song
  } | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    slideIndex: number
  } | null>(null)
  const [quickEdit, setQuickEdit] = useState<{
    songId: string
    slideIndex: number
    text: string
  } | null>(null)

  // Live state
  const liveSlide = useAppStore((s) => s.liveSlide)
  const activeLiveSlideIndex = useAppStore((s) => s.activeLiveSlideIndex)
  const mode = useAppStore((s) => s.mode)
  const goLiveSlide = useAppStore((s) => s.goLiveSlide)

  // Active playlist and filtered songs
  const activePlaylist = songPlaylists.find((p) => p.id === selectedLibraryPlaylistId)

  const currentViewSongs = useMemo(() => {
    if (!activePlaylist) return songs
    const list: Song[] = []
    for (const sId of activePlaylist.songIds) {
      const match = songs.find((s) => s.id === sId)
      if (match) list.push(match)
    }
    return list
  }, [songs, activePlaylist])

  const activeSong = currentViewSongs.find((s) => s.id === activeSongId) ?? currentViewSongs[0] ?? songs[0]
  const activeDeck = presentations.find((d) => d.id === activeDeckId) ?? presentations[0]

  const filteredSongs = currentViewSongs.filter(
    (s) =>
      s.title.toLowerCase().includes(songSearch.toLowerCase()) ||
      s.artist.toLowerCase().includes(songSearch.toLowerCase()),
  )

  const filteredDecks = presentations.filter(
    (d) =>
      d.title.toLowerCase().includes(deckSearch.toLowerCase()) ||
      d.sourceFileName.toLowerCase().includes(deckSearch.toLowerCase()),
  )

  // Mapped presentation slides for live output
  const activeDeckSlides: ProjectionSlide[] = activeDeck
    ? activeDeck.slides.map((s, idx) => ({
        kind: 'presentation',
        lines: [],
        imageUrl: s.imageUrl,
        imagePath: s.imagePath,
        badge: s.badge ?? `Slide ${idx + 1}`,
        reference: activeDeck.title,
        slideProgress: `${idx + 1} / ${activeDeck.slides.length}`,
      }))
    : []

  const isSlideLive = (slide: ProjectionSlide, index: number) => {
    if (mode !== 'live' || !liveSlide) return false
    if (activeLiveSlideIndex !== index) return false
    if (slide.imageUrl && liveSlide.imageUrl) {
      return slide.imageUrl === liveSlide.imageUrl
    }
    return liveSlide.lines.join('|') === slide.lines.join('|')
  }

  const handleOpenAddSong = () => {
    setEditingSong(null)
    setIsEditorOpen(true)
  }

  const handleOpenEditSong = () => {
    if (!activeSong) return
    setEditingSong(activeSong)
    setIsEditorOpen(true)
  }

  const handleDeleteActiveSong = () => {
    if (!activeSong) return
    if (window.confirm(`Hapus lagu "${activeSong.title}"?`)) {
      void deleteSong(activeSong.id)
    }
  }

  const handleDeleteActiveDeck = () => {
    if (!activeDeck) return
    if (window.confirm(`Hapus presentasi "${activeDeck.title}" dan seluruh gambarnya?`)) {
      void deleteDeck(activeDeck.id)
    }
  }

  const projectSongSlide = (
    song: Song,
    slide: ProjectionSlide,
    slides: ProjectionSlide[],
    index: number,
  ) => {
    if (activeSongId !== song.id) {
      setActiveSongId(song.id)
    }
    goLiveSlide(slide, slides, index)
  }

  const handleSelectGroup = (groupName: string) => {
    if (!contextMenu || !activeSong) return
    const newSlides = applySectionTag(activeSong.slides, contextMenu.slideIndex, groupName)
    const updatedSong: Song = {
      ...activeSong,
      slides: newSlides,
      rawLyrics: serializeSlidesToRawLyrics(newSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)

    if (mode === 'live' && activeLiveSlideIndex >= 0 && activeLiveSlideIndex < newSlides.length) {
      projectSongSlide(updatedSong, newSlides[activeLiveSlideIndex], newSlides, activeLiveSlideIndex)
    }
  }

  const handleRemoveSectionStart = () => {
    if (!contextMenu || !activeSong) return
    const newSlides = removeSectionStart(activeSong.slides, contextMenu.slideIndex)
    const updatedSong: Song = {
      ...activeSong,
      slides: newSlides,
      rawLyrics: serializeSlidesToRawLyrics(newSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)

    if (mode === 'live' && activeLiveSlideIndex >= 0 && activeLiveSlideIndex < newSlides.length) {
      projectSongSlide(updatedSong, newSlides[activeLiveSlideIndex], newSlides, activeLiveSlideIndex)
    }
  }

  const startQuickEdit = (slideIndex: number) => {
    if (!activeSong) return
    const targetSlide = activeSong.slides[slideIndex]
    if (!targetSlide) return
    setQuickEdit({
      songId: activeSong.id,
      slideIndex,
      text: targetSlide.lines.join('\n'),
    })
  }

  const cancelQuickEdit = () => {
    setQuickEdit(null)
  }

  const commitQuickEdit = () => {
    if (!quickEdit || !activeSong || quickEdit.songId !== activeSong.id) {
      setQuickEdit(null)
      return
    }

    const nextLines = quickEdit.text
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0)

    const targetIdx = quickEdit.slideIndex
    setQuickEdit(null)

    if (nextLines.length === 0) return

    const prevLines = activeSong.slides[targetIdx]?.lines ?? []
    if (
      nextLines.length === prevLines.length &&
      nextLines.every((line, i) => line === prevLines[i])
    ) {
      return
    }

    const newSlides = activeSong.slides.map((s, idx) =>
      idx === targetIdx ? { ...s, lines: nextLines } : s,
    )
    const updatedSong: Song = {
      ...activeSong,
      slides: newSlides,
      rawLyrics: serializeSlidesToRawLyrics(newSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)
  }

  const withReindexedSlideProgress = (slides: ProjectionSlide[]): ProjectionSlide[] =>
    slides.map((s, idx) => ({
      ...s,
      slideProgress: `${idx + 1}/${slides.length}`,
    }))

  const handleDuplicateSlide = (slideIndex: number) => {
    if (!activeSong) return
    const target = activeSong.slides[slideIndex]
    if (!target) return
    const copy: ProjectionSlide = {
      ...target,
      lines: [...target.lines],
      isSectionStart: false,
    }
    const nextSlides = [...activeSong.slides]
    nextSlides.splice(slideIndex + 1, 0, copy)
    const finalSlides = withReindexedSlideProgress(nextSlides)
    const updatedSong: Song = {
      ...activeSong,
      slides: finalSlides,
      rawLyrics: serializeSlidesToRawLyrics(finalSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)
  }

  const handleDeleteSlide = (slideIndex: number) => {
    if (!activeSong || activeSong.slides.length <= 1) return
    const removed = activeSong.slides[slideIndex]
    const nextSlides = activeSong.slides.filter((_, idx) => idx !== slideIndex)
    if (
      removed?.isSectionStart &&
      nextSlides[slideIndex] &&
      nextSlides[slideIndex].badge === removed.badge
    ) {
      nextSlides[slideIndex] = { ...nextSlides[slideIndex], isSectionStart: true }
    }
    if (quickEdit?.songId === activeSong.id) {
      setQuickEdit(null)
    }
    const finalSlides = withReindexedSlideProgress(nextSlides)
    const updatedSong: Song = {
      ...activeSong,
      slides: finalSlides,
      rawLyrics: serializeSlidesToRawLyrics(finalSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)
  }

  const handleAddSlide = () => {
    if (!activeSong) return
    const lastSlide = activeSong.slides[activeSong.slides.length - 1]
    const newSlide: ProjectionSlide = {
      kind: 'song',
      badge: lastSlide?.badge ?? 'Verse 1',
      isSectionStart: activeSong.slides.length === 0,
      reference:
        lastSlide?.reference ??
        (activeSong.artist ? `${activeSong.title} — ${activeSong.artist}` : activeSong.title),
      secondaryMeta: lastSlide?.secondaryMeta,
      lines: ['Tulis lirik baru'],
    }
    const finalSlides = withReindexedSlideProgress([...activeSong.slides, newSlide])
    const newIndex = finalSlides.length - 1
    const updatedSong: Song = {
      ...activeSong,
      slides: finalSlides,
      rawLyrics: serializeSlidesToRawLyrics(finalSlides),
      updatedAt: new Date().toISOString(),
    }
    void saveSong(updatedSong)
    setQuickEdit({
      songId: activeSong.id,
      slideIndex: newIndex,
      text: '',
    })
  }

  // Per-song quick typography & placement state (Word / ProPresenter style)
  const songOverride = activeSong?.typographyOverride
  const baseTypography = activeTheme.typography
  const baseLayout = activeTheme.layout

  const currentFontFamily = songOverride?.fontFamily ?? baseTypography.fontFamily
  const currentFontSrc =
    songOverride?.fontFamily !== undefined ? songOverride.fontSrc : baseTypography.fontSrc
  const currentFontSize = songOverride?.size ?? baseTypography.size
  const currentUppercase = songOverride?.uppercase ?? baseTypography.uppercase
  const currentAlign: TextAlign = songOverride?.align ?? baseLayout.align
  const currentPlacement: 'top' | 'middle' | 'bottom' =
    songOverride?.placementPreset && songOverride.placementPreset !== 'default'
      ? songOverride.placementPreset
      : (songOverride?.verticalAlign ?? baseLayout.verticalAlign ?? 'middle')
  const hasTypographyOverride = Boolean(
    songOverride &&
      (songOverride.fontFamily !== undefined ||
        songOverride.size !== undefined ||
        songOverride.uppercase !== undefined ||
        songOverride.align !== undefined ||
        songOverride.verticalAlign !== undefined ||
        songOverride.placementPreset !== undefined),
  )

  const previewFontFamily = currentFontSrc
    ? `"${currentFontFamily}", ${fontStack('Inter')}`
    : fontStack(currentFontFamily)

  const cardJustifyClass =
    currentPlacement === 'top'
      ? 'justify-start'
      : currentPlacement === 'bottom'
        ? 'justify-end'
        : 'justify-center'

  const cardTextAlignClass =
    currentAlign === 'left'
      ? 'text-left'
      : currentAlign === 'right'
        ? 'text-right'
        : 'text-center'

  return (
    <div className="flex-1 min-h-0 min-w-0 flex bg-ink-950 text-white overflow-hidden">
      {currentFontSrc && (
        <style>{`@font-face{font-family:"${currentFontFamily}";src:url("${currentFontSrc}");font-display:swap}`}</style>
      )}
      {/* Kolom Kiri: Library (Lagu / Presentasi Switcher) */}
      {!leftCollapsed && (
      <div
        style={{ width: leftWidth }}
        className="shrink-0 flex flex-col bg-ink-900/60 overflow-hidden"
      >
        {/* Sub-Tab Selector: [ Lagu ] [ Presentasi ] */}
        <div className="p-2 border-b border-ink-800 flex gap-1 bg-ink-950/40">
          <button
            onClick={() => setPresentationSubTab('songs')}
            className={clsx(
              'flex-1 py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              presentationSubTab === 'songs'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-xs'
                : 'text-ink-400 hover:text-white hover:bg-ink-800/60',
            )}
          >
            <Music size={13} />
            <span>Lagu ({songs.length})</span>
          </button>
          <button
            onClick={() => setPresentationSubTab('presentations')}
            className={clsx(
              'flex-1 py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              presentationSubTab === 'presentations'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-xs'
                : 'text-ink-400 hover:text-white hover:bg-ink-800/60',
            )}
          >
            <Presentation size={13} />
            <span>Presentasi ({presentations.length})</span>
          </button>
        </div>

        {/* Mode Lagu */}
        {presentationSubTab === 'songs' ? (
          <>
            {/* Hierarchical Folder & Playlist Tree */}
            <SongPlaylistTree />

            {/* Breadcrumb banner if inside a playlist */}
            {activePlaylist && (
              <div className="px-2.5 py-1.5 bg-ink-950/80 border-b border-ink-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 min-w-0 pr-1">
                  <ListMusic size={12} className="text-amber-400 shrink-0" />
                  <span className="font-semibold text-amber-300 truncate">{activePlaylist.name}</span>
                  <span className="text-[10px] text-ink-500 tabular-nums">({activePlaylist.songIds.length})</span>
                </div>
                <button
                  onClick={() => setIsAddSongsModalOpen(true)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer font-medium shrink-0"
                >
                  <Plus size={11} /> Pilih
                </button>
              </div>
            )}

            <div className="p-2 border-b border-ink-800">
              <input
                value={songSearch}
                onChange={(e) => setSongSearch(e.target.value)}
                placeholder={activePlaylist ? `Cari di ${activePlaylist.name}...` : 'Cari semua lagu...'}
                className="w-full h-7 rounded bg-ink-950 border border-ink-800 px-2 text-xs placeholder:text-ink-500 focus:outline-none focus:border-ink-600"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredSongs.length === 0 ? (
                <div className="p-4 text-center text-xs text-ink-500 space-y-2">
                  <p>
                    {songSearch
                      ? 'Lagu tidak ditemukan'
                      : activePlaylist
                        ? 'Playlist ini masih kosong'
                        : 'Belum ada lagu'}
                  </p>
                  {activePlaylist && !songSearch && (
                    <button
                      onClick={() => setIsAddSongsModalOpen(true)}
                      className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-medium cursor-pointer"
                    >
                      + Masukkan Lagu
                    </button>
                  )}
                </div>
              ) : (
                filteredSongs.map((song, index) => {
                  const isSelected = song.id === activeSong?.id
                  return (
                    <div
                      key={song.id}
                      onClick={() => setActiveSongId(song.id)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setSongMenuState({ x: e.clientX, y: e.clientY, song })
                      }}
                      className={clsx(
                        'w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer group flex items-center justify-between',
                        isSelected
                          ? 'bg-ink-800/90 border-amber-500/50 text-white shadow-sm'
                          : 'bg-ink-900/40 border-ink-800/80 text-ink-300 hover:bg-ink-850 hover:text-white',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {activePlaylist && (
                          <span className="text-[10px] font-mono text-ink-500 tabular-nums shrink-0">
                            {index + 1}.
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">
                            {song.title}
                          </div>
                          {song.artist && (
                            <div className="text-[10px] text-ink-500 truncate">
                              {song.artist}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5">
                        {/* More options button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            const rect = e.currentTarget.getBoundingClientRect()
                            setSongMenuState({ x: rect.right, y: rect.bottom, song })
                          }}
                          title="Pilihan Lagu"
                          className="opacity-0 group-hover:opacity-100 p-1 text-ink-400 hover:text-white transition-opacity cursor-pointer shrink-0"
                        >
                          <MoreVertical size={13} />
                        </button>

                        {/* Remove from playlist button */}
                        {activePlaylist && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void removeSongFromSongPlaylist(activePlaylist.id, song.id)
                            }}
                            title="Keluarkan dari playlist ini (lagu tetap aman di Semua Lagu)"
                            className="opacity-0 group-hover:opacity-100 p-1 text-ink-400 hover:text-rose-400 transition-opacity cursor-pointer shrink-0"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="p-2.5 border-t border-ink-800">
              {activePlaylist ? (
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setIsAddSongsModalOpen(true)}
                    className="flex-1 h-8 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 text-amber-300 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Pilih Lagu</span>
                  </button>
                  <button
                    onClick={handleOpenAddSong}
                    title="Tulis lagu baru ke library & masukkan ke playlist ini"
                    className="h-8 px-2.5 rounded-lg bg-ink-800 hover:bg-ink-700 text-xs font-medium flex items-center justify-center gap-1 text-ink-200 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Lagu Baru</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleOpenAddSong}
                  className="w-full h-8 rounded-lg bg-ink-800 hover:bg-ink-700 text-xs font-medium flex items-center justify-center gap-1.5 text-ink-200 transition-colors cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Tambah Lagu Baru</span>
                </button>
              )}
            </div>
          </>
        ) : (
          /* Mode Presentasi */
          <>
            <div className="p-2 border-b border-ink-800">
              <input
                value={deckSearch}
                onChange={(e) => setDeckSearch(e.target.value)}
                placeholder="Cari presentasi..."
                className="w-full h-7 rounded bg-ink-950 border border-ink-800 px-2 text-xs placeholder:text-ink-500 focus:outline-none focus:border-ink-600"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredDecks.length === 0 ? (
                <div className="p-4 text-center text-xs text-ink-500">
                  {deckSearch ? 'Presentasi tidak ditemukan' : 'Belum ada presentasi'}
                </div>
              ) : (
                filteredDecks.map((deck) => {
                  const isSelected = deck.id === activeDeck?.id
                  return (
                    <button
                      key={deck.id}
                      onClick={() => setActiveDeckId(deck.id)}
                      className={clsx(
                        'w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer group',
                        isSelected
                          ? 'bg-ink-800/90 border-amber-500/50 text-white shadow-sm'
                          : 'bg-ink-900/40 border-ink-800/80 text-ink-300 hover:bg-ink-850 hover:text-white',
                      )}
                    >
                      <div className="text-xs font-semibold truncate">
                        {deck.title}
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            <div className="p-2.5 border-t border-ink-800">
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="w-full h-8 rounded-lg bg-ink-800 hover:bg-ink-700 text-xs font-medium flex items-center justify-center gap-1.5 text-ink-200 transition-colors cursor-pointer"
              >
                <Upload size={13} />
                <span>Import File</span>
              </button>
            </div>
          </>
        )}
      </div>
      )}

      <ResizeHandle
        direction="col"
        collapsed={leftCollapsed}
        collapseSide="left"
        onToggleCollapse={() => togglePanelCollapse('left')}
        onDrag={(delta) => adjustPanelSize('left', delta)}
        onDoubleClick={() => resetPanelSize('left')}
        title="Tarik untuk mengubah lebar perpustakaan (klik ganda untuk reset)"
      />

      {/* Kolom Tengah: Slide Matrix / Grid Viewer */}
      <div className="flex-1 flex flex-col min-w-0 bg-ink-950">
        {presentationSubTab === 'songs' ? (
          /* Tampilan Slide Lagu */
          !activeSong ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-ink-500">
              <Music size={32} className="text-ink-600 mb-2" />
              <p className="text-sm font-semibold text-ink-300">Belum Ada Lagu Dipilih</p>
              <p className="text-xs text-ink-500 mt-1 max-w-sm">
                Pilih lagu dari daftar di sebelah kiri atau klik Tambah Lagu untuk memulai.
              </p>
              <button
                onClick={handleOpenAddSong}
                className="mt-4 px-4 h-8 rounded-lg bg-amber-400 hover:bg-amber-300 text-ink-950 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Plus size={13} />
                <span>Tambah Lagu Baru</span>
              </button>
            </div>
          ) : (
            <>
              {/* Header Lagu Aktif */}
              <div className="px-4 py-2.5 border-b border-ink-800 flex items-center justify-between gap-2 bg-ink-900/40 min-w-0">
                <h2 className="text-sm font-bold text-white tracking-tight truncate min-w-0 flex-1">
                  {activeSong.title}
                </h2>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={handleOpenEditSong}
                        className="h-7 px-2"
                      >
                        <Edit3 size={12} />
                        <span className="hidden lg:inline">Edit</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Edit Lagu Lengkap</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={() => {
                          if (activeSong) addSongToPlaylist(activeSong)
                        }}
                        className="h-7 px-2"
                      >
                        <ListPlus size={12} />
                        <span className="hidden lg:inline">Antrian</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Tambahkan lagu ini ke antrian ibadah</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="icon"
                        onClick={handleDeleteActiveSong}
                        className="hover:bg-red-950/40 hover:text-red-400 hover:border-red-500/30"
                      >
                        <Trash2 size={12} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Hapus Lagu</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="brand"
                        size="sm"
                        onClick={() => {
                          if (activeSong.slides.length > 0) {
                            projectSongSlide(activeSong, activeSong.slides[0], activeSong.slides, 0)
                          }
                        }}
                        className="h-7 px-2.5 font-bold"
                      >
                        <Play size={11} className="fill-current" />
                        <span className="hidden sm:inline">Mulai dari Awal</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Tayangkan dari slide pertama</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Word-style Quick Style Bar */}
              <div className="px-4 py-1.5 border-b border-ink-800/80 bg-ink-900/25 flex flex-wrap items-center gap-1.5 min-w-0">
                {/* Font family */}
                <div className="flex items-center gap-1 min-w-0">
                  <Type size={12} className="text-ink-400 shrink-0" />
                  <select
                    aria-label="Font lagu aktif"
                    title="Pilih font khusus lagu ini"
                    value={currentFontFamily}
                    onChange={(e) => {
                      const val = e.target.value
                      if (baseTypography.fontSrc && val === baseTypography.fontFamily) {
                        void updateSongTypography(activeSong.id, {
                          fontFamily: val,
                          fontSrc: baseTypography.fontSrc,
                          fontPath: baseTypography.fontPath,
                        })
                      } else {
                        void updateSongTypography(activeSong.id, {
                          fontFamily: val,
                          fontSrc: undefined,
                          fontPath: undefined,
                        })
                      }
                    }}
                    className="h-7 max-w-[136px] min-w-[96px] px-2 rounded-md bg-ink-950/80 border border-ink-800 text-[11px] text-ink-200 focus:outline-none focus:border-ink-600 cursor-pointer"
                  >
                    {baseTypography.fontSrc &&
                      !FONT_OPTIONS.some((f) => f.value === baseTypography.fontFamily) && (
                        <option value={baseTypography.fontFamily} className="bg-ink-900 text-white">
                          {baseTypography.fontFamily} (Kustom)
                        </option>
                      )}
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value} className="bg-ink-900 text-white">
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Font size A- / value / A+ */}
                <div className="flex items-center rounded-md border border-ink-800 bg-ink-950/80 overflow-hidden shrink-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={currentFontSize <= 2.0}
                        onClick={() => {
                          const nextSize = Math.max(2.0, Math.round((currentFontSize - 0.4) * 10) / 10)
                          void updateSongTypography(activeSong.id, { size: nextSize })
                        }}
                        className="h-6 rounded-none px-1.5 font-bold"
                      >
                        A-
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Kecilkan ukuran teks</TooltipContent>
                  </Tooltip>
                  <span
                    title="Ukuran teks (% tinggi layar)"
                    className={clsx(
                      'px-1.5 text-[10px] tabular-nums border-x border-ink-800 select-none leading-6',
                      songOverride?.size !== undefined ? 'text-amber-300 font-semibold' : 'text-ink-300',
                    )}
                  >
                    {currentFontSize.toFixed(1)}
                  </span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={currentFontSize >= 14.0}
                        onClick={() => {
                          const nextSize = Math.min(14.0, Math.round((currentFontSize + 0.4) * 10) / 10)
                          void updateSongTypography(activeSong.id, { size: nextSize })
                        }}
                        className="h-6 rounded-none px-1.5 font-bold"
                      >
                        A+
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Besarkan ukuran teks</TooltipContent>
                  </Tooltip>
                </div>

                {/* AA (All Capitalize) */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={currentUppercase ? 'default' : 'outline'}
                      size="xs"
                      aria-pressed={currentUppercase}
                      onClick={() =>
                        void updateSongTypography(activeSong.id, { uppercase: !currentUppercase })
                      }
                      className={clsx(
                        'h-7 px-2 font-bold tracking-wider',
                        currentUppercase &&
                          'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 hover:text-amber-200',
                      )}
                    >
                      AA
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Huruf Kapital Semua (All Caps)</TooltipContent>
                </Tooltip>

                {/* Horizontal Alignment: Kiri / Tengah / Kanan */}
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={currentAlign}
                  onValueChange={(val) => {
                    if (val) {
                      void updateSongTypography(activeSong.id, { align: val as TextAlign })
                    }
                  }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="left"
                        aria-label="Rata Kiri"
                        className="data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <AlignLeft size={12} />
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Rata Kiri</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="center"
                        aria-label="Rata Tengah"
                        className="data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <AlignCenter size={12} />
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Rata Tengah</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="right"
                        aria-label="Rata Kanan"
                        className="data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <AlignRight size={12} />
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Rata Kanan</TooltipContent>
                  </Tooltip>
                </ToggleGroup>

                {/* Camera-safe Placement: Atas / Tengah / Bawah */}
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={currentPlacement}
                  onValueChange={(val) => {
                    if (val) {
                      void updateSongTypography(activeSong.id, {
                        placementPreset: val as SongPlacementPreset,
                      })
                    }
                  }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="top"
                        aria-label="Posisi Atas"
                        className="gap-1 px-2 data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <ArrowUpToLine size={11} />
                        <span className="hidden xl:inline">Atas</span>
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Posisi Atas (lirik di bagian atas)</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="middle"
                        aria-label="Posisi Tengah"
                        className="gap-1 px-2 data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <AlignCenterVertical size={11} />
                        <span className="hidden xl:inline">Tengah</span>
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Posisi Tengah Standar</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ToggleGroupItem
                        value="bottom"
                        aria-label="Posisi Bawah"
                        className="gap-1 px-2 data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                      >
                        <ArrowDownToLine size={11} />
                        <span className="hidden xl:inline">Bawah</span>
                      </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>Lower-Third Bawah (WL tetap terlihat di kamera DSLR)</TooltipContent>
                  </Tooltip>
                </ToggleGroup>

                {hasTypographyOverride && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => void resetSongTypography(activeSong.id)}
                        className="h-7 px-2 text-amber-300/90 hover:text-amber-200 hover:bg-amber-500/10 ml-auto"
                      >
                        <RotateCcw size={11} />
                        <span>Reset Gaya</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Kembalikan gaya teks lagu ke default tema</TooltipContent>
                  </Tooltip>
                )}
              </div>

              {/* Slide Grid / Matrix Lagu */}
              <div className="flex-1 overflow-y-auto p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {activeSong.slides.map((slide, index) => {
                    const live = isSlideLive(slide, index)
                    const badgeStyle = getGroupColorClasses(slide.badge)
                    const hotkey = sectionHotkeys[slide.badge ?? '']
                    const isEditing =
                      quickEdit?.songId === activeSong.id && quickEdit.slideIndex === index

                    return (
                      <div
                        key={index}
                        onClick={() => {
                          if (!isEditing) projectSongSlide(activeSong, slide, activeSong.slides, index)
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            slideIndex: index,
                          })
                        }}
                        className={clsx(
                          'relative rounded-xl border p-4 flex flex-col justify-between transition-all aspect-video select-none group',
                          isEditing
                            ? 'border-sky-400 bg-ink-900 ring-2 ring-sky-400/30 shadow-lg'
                            : live
                              ? 'border-amber-400 bg-amber-950/30 ring-2 ring-amber-400/40 shadow-lg shadow-amber-500/10 cursor-pointer'
                              : 'border-ink-800 bg-ink-900/50 hover:border-ink-600 hover:bg-ink-900 cursor-pointer',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1 mb-2 shrink-0">
                          <span
                            className={clsx(
                              'text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border flex items-center gap-1.5 min-w-0 truncate',
                              badgeStyle,
                            )}
                          >
                            <span className="truncate">{slide.badge ?? `Slide ${index + 1}`}</span>
                            {hotkey && (
                              <kbd className="text-[9px] font-mono px-1 py-0.2 rounded bg-black/40 border border-white/20 text-white font-bold shrink-0">
                                {hotkey}
                              </kbd>
                            )}
                          </span>

                          <div className="flex items-center gap-1 shrink-0">
                            {isEditing ? (
                              <>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        commitQuickEdit()
                                      }}
                                      className="h-5 w-5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40"
                                    >
                                      <Check size={11} />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Simpan Quick Edit (Ctrl+Enter)</TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        cancelQuickEdit()
                                      }}
                                      className="h-5 w-5 bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white border border-ink-700"
                                    >
                                      <X size={11} />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Batal (Esc)</TooltipContent>
                                </Tooltip>
                              </>
                            ) : (
                              <>
                                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        type="button"
                                        size="icon-xs"
                                        variant="ghost"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          startQuickEdit(index)
                                        }}
                                        className="h-5 w-5 bg-ink-800/90 hover:bg-ink-700 text-ink-300 hover:text-amber-300"
                                      >
                                        <Pencil size={10} />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Quick Edit Lirik</TooltipContent>
                                  </Tooltip>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        type="button"
                                        size="icon-xs"
                                        variant="ghost"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleDuplicateSlide(index)
                                        }}
                                        className="h-5 w-5 bg-ink-800/90 hover:bg-ink-700 text-ink-300 hover:text-sky-300"
                                      >
                                        <Copy size={10} />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Duplikat Slide</TooltipContent>
                                  </Tooltip>
                                  {activeSong.slides.length > 1 && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon-xs"
                                          variant="ghost"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleDeleteSlide(index)
                                          }}
                                          className="h-5 w-5 bg-ink-800/90 hover:bg-red-950/70 text-ink-300 hover:text-red-300"
                                        >
                                          <Trash2 size={10} />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Hapus Slide</TooltipContent>
                                    </Tooltip>
                                  )}
                                </div>
                                {live && (
                                  <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/30">
                                    <Radio size={9} /> Live
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Seamless 1-Box WYSIWYG body shared by View Mode and Quick Edit Mode */}
                        <div
                          className={clsx(
                            'flex-1 min-h-0 flex flex-col px-1 overflow-hidden',
                            cardJustifyClass,
                            cardTextAlignClass,
                          )}
                        >
                          {isEditing ? (
                            <textarea
                              autoFocus
                              rows={Math.max(1, quickEdit.text.split('\n').length)}
                              value={quickEdit.text}
                              onChange={(e) =>
                                setQuickEdit((prev) =>
                                  prev ? { ...prev, text: e.target.value } : null,
                                )
                              }
                              onClick={(e) => e.stopPropagation()}
                              onBlur={commitQuickEdit}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault()
                                  commitQuickEdit()
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  cancelQuickEdit()
                                }
                              }}
                              placeholder="Ketik lirik..."
                              style={
                                {
                                  fontFamily: previewFontFamily,
                                  fieldSizing: 'content',
                                } as CSSProperties
                              }
                              className={clsx(
                                'w-full max-h-full bg-transparent border-0 outline-none ring-0 p-0 m-0 resize-none text-xs leading-snug text-white focus:outline-none focus:ring-0 overflow-y-auto select-text',
                                cardTextAlignClass,
                                currentUppercase && 'uppercase',
                              )}
                            />
                          ) : (
                            slide.lines.map((line, lIdx) => (
                              <div
                                key={lIdx}
                                style={{ fontFamily: previewFontFamily }}
                                className={clsx(
                                  'text-xs leading-snug line-clamp-2',
                                  currentUppercase && 'uppercase',
                                  live ? 'text-white font-semibold' : 'text-ink-300 group-hover:text-ink-100',
                                )}
                              >
                                {line}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  })}

                  {/* FreeShow-style Add Slide Card */}
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="rounded-xl border border-dashed border-ink-800 hover:border-amber-500/50 bg-ink-900/20 hover:bg-ink-900/60 p-4 flex flex-col items-center justify-center gap-1.5 aspect-video text-ink-500 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    <Plus size={18} />
                    <span className="text-xs font-medium">+ Tambah Slide</span>
                  </button>
                </div>
              </div>

              {/* Media Bin: Panel Ganti Latar Belakang Live */}
              <ResizeHandle
                direction="row"
                onDrag={(delta) => adjustPanelSize('bottom', -delta)}
                onDoubleClick={() => resetPanelSize('bottom')}
                title="Tarik untuk mengubah tinggi Media Bin (klik ganda untuk reset)"
              />
              <MediaBinPanel />
            </>
          )
        ) : (
          /* Tampilan Slide Presentasi */
          !activeDeck ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-ink-500">
              <Presentation size={36} className="text-ink-600 mb-2" />
              <p className="text-sm font-semibold text-ink-300">Belum Ada Presentasi Dipilih</p>
              <p className="text-xs text-ink-500 mt-1 max-w-sm">
                Pilih presentasi dari daftar atau klik tombol di bawah untuk mengimpor berkas PDF atau PowerPoint.
              </p>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="mt-4 px-4 h-8 rounded-lg bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Upload size={13} />
                <span>Import Presentasi (PDF / PPTX)</span>
              </button>
            </div>
          ) : (
            <>
              {/* Header Presentasi Aktif */}
              <div className="px-4 py-2.5 border-b border-ink-800 flex items-center justify-between gap-2 bg-ink-900/40 min-w-0">
                <h2 className="text-sm font-bold text-white tracking-tight truncate min-w-0 flex-1">
                  {activeDeck.title}
                </h2>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={() => {
                          if (activeDeck) addDeckToPlaylist(activeDeck)
                        }}
                        className="h-7 px-2"
                      >
                        <ListPlus size={12} />
                        <span className="hidden lg:inline">Antrian</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Tambahkan presentasi ini ke antrian ibadah</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="icon"
                        onClick={handleDeleteActiveDeck}
                        className="hover:bg-red-950/40 hover:text-red-400 hover:border-red-500/30"
                      >
                        <Trash2 size={12} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Hapus Presentasi</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="brand"
                        size="sm"
                        onClick={() => {
                          if (activeDeckSlides.length > 0) {
                            if (activeDeckId !== activeDeck.id) setActiveDeckId(activeDeck.id)
                            goLiveSlide(activeDeckSlides[0], activeDeckSlides, 0)
                          }
                        }}
                        className="h-7 px-2.5 font-bold"
                      >
                        <Play size={11} className="fill-current" />
                        <span className="hidden sm:inline">Mulai dari Awal</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Tayangkan dari slide pertama</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Slide Grid / Matrix Presentasi */}
              <div className="flex-1 overflow-y-auto p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {activeDeckSlides.map((slide, index) => {
                    const live = isSlideLive(slide, index)
                    const deckSlide = activeDeck.slides[index]

                    return (
                      <div
                        key={deckSlide?.id ?? index}
                        onClick={() => {
                          if (activeDeckId !== activeDeck.id) setActiveDeckId(activeDeck.id)
                          goLiveSlide(slide, activeDeckSlides, index)
                        }}
                        className={clsx(
                          'relative rounded-xl border flex flex-col justify-between transition-all cursor-pointer aspect-video select-none group overflow-hidden bg-black',
                          live
                            ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-lg shadow-amber-500/10'
                            : 'border-ink-800 hover:border-ink-600',
                        )}
                      >
                        {/* Slide Image Preview */}
                        <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
                          {slide.imageUrl ? (
                            <img
                              src={slide.imageUrl}
                              alt=""
                              className="w-full h-full object-contain"
                              loading="lazy"
                            />
                          ) : (
                            <div className="text-ink-600 flex items-center justify-center">
                              <FileText size={28} />
                            </div>
                          )}
                        </div>

                        {/* Top Minimal Index + Hover Delete */}
                        <div className="relative z-10 p-2 flex items-center justify-between w-full pointer-events-none">
                          <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-black/60 text-white/90 backdrop-blur-xs">
                            {index + 1}
                          </span>

                          <div className="flex items-center gap-1">
                            {deckSlide && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="ghost"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      const label = slide.badge ?? `Slide ${index + 1}`
                                      const msg =
                                        activeDeck.slides.length <= 1
                                          ? `Ini slide terakhir. Hapus presentasi "${activeDeck.title}"?`
                                          : `Hapus ${label} dari presentasi "${activeDeck.title}"?`
                                      if (window.confirm(msg)) {
                                        void deleteDeckSlide(activeDeck.id, deckSlide.id)
                                      }
                                    }}
                                    className="pointer-events-auto opacity-0 group-hover:opacity-100 h-6 w-6 bg-black/75 hover:bg-red-950/90 text-ink-300 hover:text-red-300 border border-white/10 transition-opacity"
                                  >
                                    <Trash2 size={11} />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Hapus slide ini</TooltipContent>
                              </Tooltip>
                            )}

                            {live && (
                              <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-black/80 px-1.5 py-0.5 rounded border border-amber-400/50">
                                <Radio size={9} /> Live
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Media Bin: Panel Ganti Latar Belakang Live */}
              <ResizeHandle
                direction="row"
                onDrag={(delta) => adjustPanelSize('bottom', -delta)}
                onDoubleClick={() => resetPanelSize('bottom')}
                title="Tarik untuk mengubah tinggi Media Bin (klik ganda untuk reset)"
              />
              <MediaBinPanel />
            </>
          )
        )}
      </div>

      {/* Modal Editor Lagu */}
      <SongEditorModal
        isOpen={isEditorOpen}
        song={editingSong}
        onClose={() => setIsEditorOpen(false)}
        onSave={(saved) => {
          const merged: Song = editingSong
            ? {
                ...saved,
                typographyOverride: saved.typographyOverride ?? editingSong.typographyOverride,
                defaultBackgroundPath:
                  saved.defaultBackgroundPath ?? editingSong.defaultBackgroundPath,
              }
            : saved
          void saveSong(merged)
        }}
      />

      {/* Modal Tambah Lagu ke Playlist */}
      {isAddSongsModalOpen && activePlaylist && (
        <AddSongsToPlaylistModal
          isOpen={isAddSongsModalOpen}
          playlist={activePlaylist}
          onClose={() => setIsAddSongsModalOpen(false)}
        />
      )}

      {/* Modal Import Presentasi (PDF / PPTX) */}
      <ImportPresentationModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportComplete={(deck) => {
          void saveDeck(deck)
        }}
      />

      {/* Context Menu Tag Seksi Lagu */}
      {contextMenu && activeSong && (
        <SectionContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          targetIndex={contextMenu.slideIndex}
          currentBadge={activeSong.slides[contextMenu.slideIndex]?.badge}
          isSectionStart={activeSong.slides[contextMenu.slideIndex]?.isSectionStart}
          onQuickEdit={() => startQuickEdit(contextMenu.slideIndex)}
          onSelectGroup={handleSelectGroup}
          onRemoveSectionStart={handleRemoveSectionStart}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Context Menu Pilihan Lagu */}
      {songMenuState && (
        <SongContextMenu
          x={songMenuState.x}
          y={songMenuState.y}
          song={songMenuState.song}
          onClose={() => setSongMenuState(null)}
          onEditSong={(s) => {
            setEditingSong(s)
            setIsEditorOpen(true)
          }}
          onDeleteSong={(s) => {
            if (window.confirm(`Hapus lagu "${s.title}" dari library?`)) {
              void deleteSong(s.id)
            }
          }}
          onAddToRundown={(s) => addSongToPlaylist(s)}
          onCreatePlaylist={(folderId) => {
            const name = window.prompt('Nama Playlist Baru:')
            if (name && name.trim()) {
              void createSongPlaylist(name.trim(), folderId).then((newId) => {
                if (newId && songMenuState?.song) {
                  void addSongsToSongPlaylist(newId, [songMenuState.song.id])
                }
              })
            }
          }}
        />
      )}
    </div>
  )
}
