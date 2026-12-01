import { useState, useMemo } from 'react'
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
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import type { ProjectionSlide } from '../../types/projection'
import type { Song } from '../../types/song'
import { SongEditorModal } from './SongEditorModal'
import { MediaBinPanel } from './MediaBinPanel'
import { ImportPresentationModal } from './ImportPresentationModal'
import { SectionContextMenu } from './SectionContextMenu'
import { ResizeHandle } from '../ui/ResizeHandle'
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

  // Presentations store
  const presentations = useAppStore((s) => s.presentations)
  const activeDeckId = useAppStore((s) => s.activeDeckId)
  const setActiveDeckId = useAppStore((s) => s.setActiveDeckId)
  const saveDeck = useAppStore((s) => s.saveDeck)
  const deleteDeck = useAppStore((s) => s.deleteDeck)
  const addDeckToPlaylist = useAppStore((s) => s.addDeckToPlaylist)

  // Panel resizing store
  const leftWidth = useAppStore((s) => s.panelSizes.left)
  const adjustPanelSize = useAppStore((s) => s.adjustPanelSize)
  const resetPanelSize = useAppStore((s) => s.resetPanelSize)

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
      goLiveSlide(newSlides[activeLiveSlideIndex], newSlides, activeLiveSlideIndex)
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
      goLiveSlide(newSlides[activeLiveSlideIndex], newSlides, activeLiveSlideIndex)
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

  return (
    <div className="flex-1 min-h-0 flex bg-ink-950 text-white">
      {/* Kolom Kiri: Library (Lagu / Presentasi Switcher) */}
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

      <ResizeHandle
        direction="col"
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
              <div className="px-5 py-3 border-b border-ink-800 flex items-center justify-between bg-ink-900/40">
                <h2 className="text-sm font-bold text-white tracking-tight">
                  {activeSong.title}
                </h2>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleOpenEditSong}
                    title="Edit Lagu"
                    className="h-8 px-2.5 rounded-lg bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer border border-ink-700/60"
                  >
                    <Edit3 size={13} />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => {
                      if (activeSong) addSongToPlaylist(activeSong)
                    }}
                    title="Tambahkan lagu ini ke antrian ibadah"
                    className="h-8 px-2.5 rounded-lg bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer border border-ink-700/60"
                  >
                    <ListPlus size={13} />
                    <span>Antrian</span>
                  </button>

                  <button
                    onClick={handleDeleteActiveSong}
                    title="Hapus Lagu"
                    className="h-8 w-8 rounded-lg bg-ink-800 hover:bg-red-950/40 text-ink-400 hover:text-red-400 flex items-center justify-center transition-colors cursor-pointer border border-ink-700/60"
                  >
                    <Trash2 size={13} />
                  </button>

                  <button
                    onClick={() => {
                      if (activeSong.slides.length > 0) {
                        goLiveSlide(activeSong.slides[0], activeSong.slides, 0)
                      }
                    }}
                    className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-ink-950 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <Play size={12} className="fill-current" />
                    <span>Mulai dari Awal</span>
                  </button>
                </div>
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
                          if (!isEditing) goLiveSlide(slide, activeSong.slides, index)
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
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span
                            className={clsx(
                              'text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border flex items-center gap-1.5',
                              badgeStyle,
                            )}
                          >
                            <span>{slide.badge ?? `Slide ${index + 1}`}</span>
                            {hotkey && (
                              <kbd className="text-[9px] font-mono px-1 py-0.2 rounded bg-black/40 border border-white/20 text-white font-bold">
                                {hotkey}
                              </kbd>
                            )}
                          </span>

                          <div className="flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  title="Simpan Quick Edit (Ctrl+Enter)"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    commitQuickEdit()
                                  }}
                                  className="p-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-colors cursor-pointer"
                                >
                                  <Check size={11} />
                                </button>
                                <button
                                  type="button"
                                  title="Batal (Esc)"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    cancelQuickEdit()
                                  }}
                                  className="p-1 rounded bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white border border-ink-700 transition-colors cursor-pointer"
                                >
                                  <X size={11} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  title="Quick Edit Lirik"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    startQuickEdit(index)
                                  }}
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded bg-ink-800/90 hover:bg-ink-700 text-ink-300 hover:text-amber-300 transition-opacity cursor-pointer"
                                >
                                  <Pencil size={11} />
                                </button>
                                {live && (
                                  <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/30">
                                    <Radio size={9} /> Live
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {isEditing ? (
                          <textarea
                            autoFocus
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
                            placeholder="Ketik lirik (Ctrl+Enter simpan, Esc batal)..."
                            className="flex-1 w-full resize-none rounded-lg bg-ink-950/90 border border-ink-700 px-2 py-1.5 text-xs text-white text-center leading-snug focus:outline-none focus:border-sky-400"
                          />
                        ) : (
                          <div className="flex-1 flex flex-col justify-center text-center px-1 overflow-hidden">
                            {slide.lines.map((line, lIdx) => (
                              <div
                                key={lIdx}
                                className={clsx(
                                  'text-xs leading-snug line-clamp-2',
                                  live ? 'text-white font-semibold' : 'text-ink-300 group-hover:text-ink-100',
                                )}
                              >
                                {line}
                              </div>
                            ))}
                          </div>
                        )}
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
              <div className="px-5 py-3 border-b border-ink-800 flex items-center justify-between bg-ink-900/40">
                <h2 className="text-sm font-bold text-white tracking-tight">
                  {activeDeck.title}
                </h2>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (activeDeck) addDeckToPlaylist(activeDeck)
                    }}
                    title="Tambahkan presentasi ini ke antrian ibadah"
                    className="h-8 px-2.5 rounded-lg bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer border border-ink-700/60"
                  >
                    <ListPlus size={13} />
                    <span>Antrian</span>
                  </button>

                  <button
                    onClick={handleDeleteActiveDeck}
                    title="Hapus Presentasi"
                    className="h-8 w-8 rounded-lg bg-ink-800 hover:bg-red-950/40 text-ink-400 hover:text-red-400 flex items-center justify-center transition-colors cursor-pointer border border-ink-700/60"
                  >
                    <Trash2 size={13} />
                  </button>

                  <button
                    onClick={() => {
                      if (activeDeckSlides.length > 0) {
                        goLiveSlide(activeDeckSlides[0], activeDeckSlides, 0)
                      }
                    }}
                    className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-ink-950 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    <Play size={12} className="fill-current" />
                    <span>Mulai dari Awal</span>
                  </button>
                </div>
              </div>

              {/* Slide Grid / Matrix Presentasi */}
              <div className="flex-1 overflow-y-auto p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {activeDeckSlides.map((slide, index) => {
                    const live = isSlideLive(slide, index)

                    return (
                      <div
                        key={index}
                        onClick={() => goLiveSlide(slide, activeDeckSlides, index)}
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

                        {/* Top Minimal Index */}
                        <div className="relative z-10 p-2 flex items-center justify-between w-full pointer-events-none">
                          <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-black/60 text-white/90 backdrop-blur-xs">
                            {index + 1}
                          </span>

                          {live && (
                            <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-black/80 px-1.5 py-0.5 rounded border border-amber-400/50">
                              <Radio size={9} /> Live
                            </span>
                          )}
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
          void saveSong(saved)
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
