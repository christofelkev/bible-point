import type { StateCreator, StoreApi } from 'zustand'
import type { AppState, SongSlice } from '../types'
import type { Song, SongFolder, SongPlaylist, TypographyQuickOverride } from '../../types/song'
import { songStore, libraryTreeStore } from '../../services/songs'
import { DEFAULT_SECTION_HOTKEYS } from '../../data/songHotkeys'

async function commitSongTypography(
  set: StoreApi<AppState>['setState'],
  get: StoreApi<AppState>['getState'],
  updatedSong: Song,
  prevSlides: Song['slides'],
) {
  const {
    songs,
    activeLiveSlideIndex,
    activePlaylistId,
    activeSongId,
    mode,
    liveSlide,
    liveSongSlides,
  } = get()
  const nextSongs = songs.map((s) => (s.id === updatedSong.id ? updatedSong : s))

  const slidesMatchLive =
    !activePlaylistId &&
    mode === 'live' &&
    liveSlide?.kind === 'song' &&
    activeLiveSlideIndex >= 0 &&
    (activeSongId === updatedSong.id ||
      (prevSlides.length > 0 &&
        liveSongSlides.length === prevSlides.length &&
        liveSongSlides.every((s, i) => s.lines.join('\n') === prevSlides[i]?.lines.join('\n'))))

  set({
    songs: nextSongs,
    ...(slidesMatchLive && activeSongId !== updatedSong.id ? { activeSongId: updatedSong.id } : {}),
  })
  await songStore.save(nextSongs)
  get().syncSongChanges(updatedSong, prevSlides)

  if (slidesMatchLive) {
    get().publish()
  }
}

export const createSongSlice: StateCreator<AppState, [], [], SongSlice> = (set, get) => ({
  songs: [],
  activeSongId: null,
  sectionHotkeys: DEFAULT_SECTION_HOTKEYS,
  songFolders: [],
  songPlaylists: [],
  selectedLibraryPlaylistId: null,
  expandedFolderIds: [],

  async loadSongs() {
    const loaded = await songStore.load()
    if (loaded) {
      set({ songs: loaded })
    }
  },

  async saveSong(song) {
    const { songs } = get()
    const idx = songs.findIndex((s) => s.id === song.id)
    const prevSlides = idx >= 0 ? songs[idx].slides : undefined
    let nextSongs: Song[]
    if (idx >= 0) {
      nextSongs = [...songs]
      nextSongs[idx] = song
    } else {
      nextSongs = [song, ...songs]
    }
    set({ songs: nextSongs, activeSongId: song.id, presentationSubTab: 'songs' })
    await songStore.save(nextSongs)
    get().syncSongChanges(song, prevSlides)

    if (idx < 0 && get().selectedLibraryPlaylistId) {
      void get().addSongsToSongPlaylist(get().selectedLibraryPlaylistId!, [song.id])
    }
  },

  async deleteSong(id) {
    const { songs, activeSongId, songFolders, songPlaylists } = get()
    const nextSongs = songs.filter((s) => s.id !== id)
    const nextActive = activeSongId === id ? (nextSongs[0]?.id ?? null) : activeSongId

    // Clean up from playlists if referenced
    let playlistsChanged = false
    const nextPlaylists = songPlaylists.map((p) => {
      if (p.songIds.includes(id)) {
        playlistsChanged = true
        return { ...p, songIds: p.songIds.filter((sId) => sId !== id) }
      }
      return p
    })

    set({ songs: nextSongs, activeSongId: nextActive, songPlaylists: nextPlaylists })
    await songStore.save(nextSongs)
    if (playlistsChanged) {
      await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
    }
  },

  setActiveSongId(id) {
    set({ activeSongId: id })
  },

  setSectionHotkeys(hotkeys) {
    set({ sectionHotkeys: hotkeys })
  },

  async updateSongTypography(songId, patch) {
    const target = get().songs.find((s) => s.id === songId)
    if (!target) return

    const nextOverride: TypographyQuickOverride = {
      ...target.typographyOverride,
      ...patch,
    }
    if ('fontFamily' in patch && patch.fontSrc === undefined) {
      delete nextOverride.fontSrc
      delete nextOverride.fontPath
    }

    const updatedSong: Song = {
      ...target,
      typographyOverride: nextOverride,
      updatedAt: new Date().toISOString(),
    }
    await commitSongTypography(set, get, updatedSong, target.slides)
  },

  async resetSongTypography(songId) {
    const target = get().songs.find((s) => s.id === songId)
    if (!target || !target.typographyOverride) return

    const { typographyOverride: _removed, ...rest } = target
    const updatedSong: Song = {
      ...rest,
      updatedAt: new Date().toISOString(),
    }
    await commitSongTypography(set, get, updatedSong, target.slides)
  },

  async loadLibraryTree() {
    const tree = await libraryTreeStore.load()
    if (tree) {
      const folderIds = tree.folders.map((f) => f.id)
      set({
        songFolders: tree.folders,
        songPlaylists: tree.playlists,
        expandedFolderIds: folderIds,
      })
    }
  },

  async createSongFolder(name: string) {
    const trimmed = name.trim()
    if (!trimmed) return ''
    const id = `folder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const newFolder: SongFolder = {
      id,
      name: trimmed,
      createdAt: new Date().toISOString(),
    }
    const { songFolders, songPlaylists, expandedFolderIds } = get()
    const nextFolders = [...songFolders, newFolder]
    const nextExpanded = expandedFolderIds.includes(id) ? expandedFolderIds : [...expandedFolderIds, id]
    set({ songFolders: nextFolders, expandedFolderIds: nextExpanded })
    await libraryTreeStore.save({ folders: nextFolders, playlists: songPlaylists })
    return id
  },

  async renameSongFolder(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    const { songFolders, songPlaylists } = get()
    const nextFolders = songFolders.map((f) =>
      f.id === id ? { ...f, name: trimmed, updatedAt: new Date().toISOString() } : f,
    )
    set({ songFolders: nextFolders })
    await libraryTreeStore.save({ folders: nextFolders, playlists: songPlaylists })
  },

  async deleteSongFolder(id: string) {
    const { songFolders, songPlaylists, selectedLibraryPlaylistId, expandedFolderIds } = get()
    const nextFolders = songFolders.filter((f) => f.id !== id)
    const deletedPlaylistIds = new Set(songPlaylists.filter((p) => p.folderId === id).map((p) => p.id))
    const nextPlaylists = songPlaylists.filter((p) => p.folderId !== id)
    const nextSelected = selectedLibraryPlaylistId && deletedPlaylistIds.has(selectedLibraryPlaylistId)
      ? null
      : selectedLibraryPlaylistId
    const nextExpanded = expandedFolderIds.filter((fId) => fId !== id)

    set({
      songFolders: nextFolders,
      songPlaylists: nextPlaylists,
      selectedLibraryPlaylistId: nextSelected,
      expandedFolderIds: nextExpanded,
    })
    await libraryTreeStore.save({ folders: nextFolders, playlists: nextPlaylists })
  },

  async createSongPlaylist(name: string, folderId?: string | null) {
    const trimmed = name.trim()
    if (!trimmed) return ''
    const id = `playlist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const newPlaylist: SongPlaylist = {
      id,
      name: trimmed,
      folderId: folderId ?? null,
      songIds: [],
      createdAt: new Date().toISOString(),
    }
    const { songFolders, songPlaylists, expandedFolderIds } = get()
    const nextPlaylists = [...songPlaylists, newPlaylist]
    const nextExpanded = folderId && !expandedFolderIds.includes(folderId)
      ? [...expandedFolderIds, folderId]
      : expandedFolderIds

    set({
      songPlaylists: nextPlaylists,
      selectedLibraryPlaylistId: id,
      expandedFolderIds: nextExpanded,
    })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
    return id
  },

  async renameSongPlaylist(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    const { songFolders, songPlaylists } = get()
    const nextPlaylists = songPlaylists.map((p) =>
      p.id === id ? { ...p, name: trimmed, updatedAt: new Date().toISOString() } : p,
    )
    set({ songPlaylists: nextPlaylists })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
  },

  async deleteSongPlaylist(id: string) {
    const { songFolders, songPlaylists, selectedLibraryPlaylistId } = get()
    const nextPlaylists = songPlaylists.filter((p) => p.id !== id)
    const nextSelected = selectedLibraryPlaylistId === id ? null : selectedLibraryPlaylistId

    set({
      songPlaylists: nextPlaylists,
      selectedLibraryPlaylistId: nextSelected,
    })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
  },

  async addSongsToSongPlaylist(playlistId: string, songIds: string[]) {
    const { songFolders, songPlaylists } = get()
    const target = songPlaylists.find((p) => p.id === playlistId)
    if (!target) return

    const existingSet = new Set(target.songIds)
    const nextSongIds = [...target.songIds]
    for (const sId of songIds) {
      if (!existingSet.has(sId)) {
        nextSongIds.push(sId)
        existingSet.add(sId)
      }
    }

    const nextPlaylists = songPlaylists.map((p) =>
      p.id === playlistId
        ? { ...p, songIds: nextSongIds, updatedAt: new Date().toISOString() }
        : p,
    )
    set({ songPlaylists: nextPlaylists })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
  },

  async removeSongFromSongPlaylist(playlistId: string, songId: string) {
    const { songFolders, songPlaylists } = get()
    const target = songPlaylists.find((p) => p.id === playlistId)
    if (!target) return

    const nextSongIds = target.songIds.filter((id) => id !== songId)
    const nextPlaylists = songPlaylists.map((p) =>
      p.id === playlistId
        ? { ...p, songIds: nextSongIds, updatedAt: new Date().toISOString() }
        : p,
    )
    set({ songPlaylists: nextPlaylists })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
  },

  async reorderSongsInSongPlaylist(playlistId: string, songIds: string[]) {
    const { songFolders, songPlaylists } = get()
    const nextPlaylists = songPlaylists.map((p) =>
      p.id === playlistId
        ? { ...p, songIds, updatedAt: new Date().toISOString() }
        : p,
    )
    set({ songPlaylists: nextPlaylists })
    await libraryTreeStore.save({ folders: songFolders, playlists: nextPlaylists })
  },

  setSelectedLibraryPlaylistId(id: string | null) {
    set({ selectedLibraryPlaylistId: id })
  },

  toggleFolderExpanded(folderId: string) {
    const { expandedFolderIds } = get()
    if (expandedFolderIds.includes(folderId)) {
      set({ expandedFolderIds: expandedFolderIds.filter((id) => id !== folderId) })
    } else {
      set({ expandedFolderIds: [...expandedFolderIds, folderId] })
    }
  },
})
