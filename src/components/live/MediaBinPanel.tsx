import { useState, useRef, useId } from 'react'
import {
  Upload,
  RotateCcw,
  Film,
  Layers,
  Trash2,
  FolderPlus,
  FolderSync,
  RefreshCw,
  Pencil,
  Link2,
  Check,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import type { Background } from '../../types/theme'
import { STOCK_BACKGROUNDS } from '../../data/stockMedia'
import {
  importBackgroundFile,
  isSupportedMediaFile,
  pickMediaFolderDialog,
} from '../../services/media'
import { backgroundCss } from '../stage/StageBackground'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'

function backgroundFolderId(bg: Background): string | undefined {
  return 'folderId' in bg ? bg.folderId : undefined
}

function withMediaFolder(bg: Background, folderId: string | undefined): Background {
  if (!folderId || bg.kind === 'camera') return bg
  return { ...bg, folderId }
}

export function MediaBinPanel() {
  const theme = useAppStore((s) => s.theme)
  const liveBackgroundOverride = useAppStore((s) => s.liveBackgroundOverride)
  const mediaLibrary = useAppStore((s) => s.mediaLibrary)
  const mediaFolders = useAppStore((s) => s.mediaFolders)
  const activeMediaFolderId = useAppStore((s) => s.activeMediaFolderId)
  const isDesktop = useAppStore((s) => s.isDesktop)

  const setLiveBackgroundOverride = useAppStore((s) => s.setLiveBackgroundOverride)
  const addMediaAsset = useAppStore((s) => s.addMediaAsset)
  const removeMediaAsset = useAppStore((s) => s.removeMediaAsset)
  const createMediaFolder = useAppStore((s) => s.createMediaFolder)
  const renameMediaFolder = useAppStore((s) => s.renameMediaFolder)
  const deleteMediaFolder = useAppStore((s) => s.deleteMediaFolder)
  const setActiveMediaFolderId = useAppStore((s) => s.setActiveMediaFolderId)
  const moveMediaAssetToFolder = useAppStore((s) => s.moveMediaAssetToFolder)
  const importMediaFolderPath = useAppStore((s) => s.importMediaFolderPath)
  const syncSmartMediaFolder = useAppStore((s) => s.syncSmartMediaFolder)
  const bottomHeight = useAppStore((s) => s.panelSizes.bottom)

  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'gradient'>('all')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [isAddingFolder, setIsAddingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const dirInputRef = useRef<HTMLInputElement>(null)
  const fileInputId = useId()
  const dirInputId = useId()

  const activeFolder = mediaFolders.find((f) => f.id === activeMediaFolderId) ?? null

  const allMedia: Array<{ bg: Background; isUser: boolean; userIndex?: number }> = [
    ...mediaLibrary.map((bg, idx) => ({ bg, isUser: true, userIndex: idx })),
    ...(activeFolder ? [] : STOCK_BACKGROUNDS.map((bg) => ({ bg, isUser: false }))),
  ]

  const filtered = allMedia.filter(({ bg, isUser }) => {
    if (activeFolder && (!isUser || backgroundFolderId(bg) !== activeFolder.id)) {
      return false
    }
    if (filter === 'all') return true
    if (filter === 'image') return bg.kind === 'image'
    if (filter === 'video') return bg.kind === 'video'
    if (filter === 'gradient') return bg.kind === 'gradient' || bg.kind === 'solid'
    return true
  })

  const currentBg = liveBackgroundOverride ?? theme.background

  const isCurrentActive = (bg: Background) => {
    if (bg.kind === 'solid' && currentBg.kind === 'solid') {
      return bg.color === currentBg.color
    }
    if (bg.kind === 'gradient' && currentBg.kind === 'gradient') {
      return (
        bg.shape === currentBg.shape &&
        bg.angle === currentBg.angle &&
        JSON.stringify(bg.stops) === JSON.stringify(currentBg.stops)
      )
    }
    if (
      (bg.kind === 'image' || bg.kind === 'video') &&
      (currentBg.kind === 'image' || currentBg.kind === 'video')
    ) {
      return bg.path ? bg.path === currentBg.path : bg.src === currentBg.src
    }
    return false
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    setUploadError(null)
    setIsUploading(true)
    const errors: string[] = []
    let lastImported: Background | null = null

    try {
      for (const file of files) {
        try {
          const imported = withMediaFolder(
            await importBackgroundFile(file),
            activeFolder?.id,
          )
          addMediaAsset(imported)
          lastImported = imported
        } catch (err) {
          errors.push(err instanceof Error ? err.message : file.name)
        }
      }
      if (files.length === 1 && lastImported) {
        setLiveBackgroundOverride(lastImported)
      }
      if (errors.length > 0) {
        setUploadError(errors[0])
      }
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleBrowserFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => isSupportedMediaFile(f.name))
    if (dirInputRef.current) dirInputRef.current.value = ''

    if (files.length === 0) {
      setUploadError('Tidak ada berkas gambar atau video yang didukung di folder ini.')
      return
    }

    setUploadError(null)
    setIsUploading(true)
    try {
      const relPath = files[0].webkitRelativePath
      const folderName = relPath?.split('/')[0]?.trim() || 'Folder Impor'
      const existing = mediaFolders.find(
        (f) => f.name.toLowerCase() === folderName.toLowerCase(),
      )
      const targetId = existing ? existing.id : createMediaFolder(folderName)
      if (existing) setActiveMediaFolderId(existing.id)

      const existingLabels = new Set(
        mediaLibrary
          .filter((bg) => backgroundFolderId(bg) === targetId && 'label' in bg && bg.label)
          .map((bg) => ('label' in bg ? bg.label : '')),
      )

      for (const file of files) {
        if (existingLabels.has(file.name)) continue
        const imported = withMediaFolder(await importBackgroundFile(file), targetId)
        addMediaAsset(imported)
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengimpor folder')
    } finally {
      setIsUploading(false)
    }
  }

  const handleCreateFolderSubmit = () => {
    const trimmed = newFolderName.trim()
    if (trimmed) {
      createMediaFolder(trimmed)
    }
    setNewFolderName('')
    setIsAddingFolder(false)
  }

  const handleRenameSubmit = () => {
    if (renamingFolderId && renameValue.trim()) {
      renameMediaFolder(renamingFolderId, renameValue.trim())
    }
    setRenamingFolderId(null)
    setRenameValue('')
  }

  const handleSmartFolderClick = async () => {
    setUploadError(null)
    if (!isDesktop) {
      dirInputRef.current?.click()
      return
    }

    setIsSyncing(true)
    try {
      const folderPath = await pickMediaFolderDialog()
      if (!folderPath) return

      const existing = mediaFolders.find((f) => f.linkedPath === folderPath)
      const folderName = folderPath.split(/[/\\]/).filter(Boolean).pop() || 'Smart Folder'
      const targetId = existing ? existing.id : createMediaFolder(folderName, folderPath)
      if (existing) setActiveMediaFolderId(existing.id)

      await importMediaFolderPath(targetId, folderPath)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal memindai folder')
    } finally {
      setIsSyncing(false)
    }
  }

  const handleSyncActiveFolder = async () => {
    if (!activeFolder?.linkedPath) return
    setUploadError(null)
    setIsSyncing(true)
    try {
      await syncSmartMediaFolder(activeFolder.id)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal menyinkronkan folder')
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <div
      style={{ height: bottomHeight }}
      className="bg-ink-900/90 flex flex-col shrink-0 overflow-hidden"
    >
      {/* Top Bar Media Bin */}
      <div className="px-4 py-1.5 border-b border-ink-800/80 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Layers size={14} className="text-amber-400 shrink-0" />
          <span className="font-semibold text-ink-200 text-xs truncate">
            Latar Belakang
          </span>
        </div>

        {/* Filter Pills & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-ink-950 p-0.5 rounded-lg border border-ink-800 text-[10px]">
            <button
              onClick={() => setFilter('all')}
              className={clsx(
                'px-2 py-0.5 rounded transition-colors cursor-pointer',
                filter === 'all' ? 'bg-ink-800 text-white font-semibold' : 'text-ink-400 hover:text-ink-200',
              )}
            >
              Semua
            </button>
            <button
              onClick={() => setFilter('image')}
              className={clsx(
                'px-2 py-0.5 rounded transition-colors cursor-pointer',
                filter === 'image' ? 'bg-ink-800 text-white font-semibold' : 'text-ink-400 hover:text-ink-200',
              )}
            >
              Gambar
            </button>
            <button
              onClick={() => setFilter('video')}
              className={clsx(
                'px-2 py-0.5 rounded transition-colors cursor-pointer',
                filter === 'video' ? 'bg-ink-800 text-white font-semibold' : 'text-ink-400 hover:text-ink-200',
              )}
            >
              Video
            </button>
            <button
              onClick={() => setFilter('gradient')}
              className={clsx(
                'px-2 py-0.5 rounded transition-colors cursor-pointer',
                filter === 'gradient' ? 'bg-ink-800 text-white font-semibold' : 'text-ink-400 hover:text-ink-200',
              )}
            >
              Gradien
            </button>
          </div>

          {/* Reset Override Button */}
          {liveBackgroundOverride && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setLiveBackgroundOverride(null)}
                  className="h-6 px-2 rounded bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white text-[10px] font-medium flex items-center gap-1 transition-colors cursor-pointer border border-ink-700"
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Kembalikan latar belakang ke tema asal</TooltipContent>
            </Tooltip>
          )}

          {/* Multi-file Upload Button */}
          <input
            id={fileInputId}
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/mp4,video/webm"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-6 px-2.5 rounded bg-amber-400/90 hover:bg-amber-300 text-ink-950 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
              >
                <Upload size={10} />
                <span>{isUploading ? 'Mengunggah...' : 'Unggah'}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Unggah satu atau banyak gambar/video</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Compact Folder Bar */}
      {bottomHeight >= 80 && (
        <div className="px-4 py-1 border-b border-ink-800/60 bg-ink-950/40 flex items-center gap-1.5 overflow-x-auto text-[10px] shrink-0">
          <button
            onClick={() => setActiveMediaFolderId(null)}
            className={clsx(
              'px-2 py-0.5 rounded-md transition-colors shrink-0 cursor-pointer',
              activeFolder === null
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-semibold'
                : 'text-ink-400 hover:text-ink-200 hover:bg-ink-800/70 border border-transparent',
            )}
          >
            Semua
          </button>

          {mediaFolders.map((folder) => {
            const isSelected = activeFolder?.id === folder.id
            if (renamingFolderId === folder.id) {
              return (
                <div key={folder.id} className="flex items-center gap-1 shrink-0">
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRenameSubmit()
                      if (e.key === 'Escape') {
                        setRenamingFolderId(null)
                        setRenameValue('')
                      }
                    }}
                    className="h-5 w-24 px-1.5 rounded bg-ink-900 border border-amber-400/60 text-ink-100 text-[10px] outline-none"
                  />
                  <button
                    onClick={handleRenameSubmit}
                    title="Simpan"
                    className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <Check size={11} />
                  </button>
                  <button
                    onClick={() => {
                      setRenamingFolderId(null)
                      setRenameValue('')
                    }}
                    title="Batal"
                    className="p-0.5 text-ink-400 hover:text-ink-200 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </div>
              )
            }

            return (
              <button
                key={folder.id}
                onClick={() => setActiveMediaFolderId(folder.id)}
                title={folder.linkedPath ? `Smart Folder: ${folder.linkedPath}` : folder.name}
                className={clsx(
                  'px-2 py-0.5 rounded-md transition-colors shrink-0 flex items-center gap-1 cursor-pointer',
                  isSelected
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-semibold'
                    : 'text-ink-300 hover:text-white hover:bg-ink-800/70 border border-ink-800/80',
                )}
              >
                {folder.linkedPath && <Link2 size={9} className="text-amber-400/90 shrink-0" />}
                <span>{folder.name}</span>
              </button>
            )
          })}

          {isAddingFolder ? (
            <div className="flex items-center gap-1 shrink-0">
              <input
                autoFocus
                placeholder="Nama folder..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFolderSubmit()
                  if (e.key === 'Escape') {
                    setIsAddingFolder(false)
                    setNewFolderName('')
                  }
                }}
                className="h-5 w-24 px-1.5 rounded bg-ink-900 border border-amber-400/60 text-ink-100 text-[10px] outline-none"
              />
              <button
                onClick={handleCreateFolderSubmit}
                title="Buat folder"
                className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Check size={11} />
              </button>
              <button
                onClick={() => {
                  setIsAddingFolder(false)
                  setNewFolderName('')
                }}
                title="Batal"
                className="p-0.5 text-ink-400 hover:text-ink-200 cursor-pointer"
              >
                <X size={11} />
              </button>
            </div>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => {
                    setNewFolderName('')
                    setIsAddingFolder(true)
                  }}
                  className="px-1.5 py-0.5 rounded text-ink-400 hover:text-white hover:bg-ink-800/70 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <FolderPlus size={11} />
                  <span>+ Folder</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Buat folder media baru</TooltipContent>
            </Tooltip>
          )}

          {/* Browser directory fallback input */}
          <input
            id={dirInputId}
            ref={dirInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            onChange={handleBrowserFolderUpload}
            className="hidden"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                disabled={isSyncing || isUploading}
                onClick={handleSmartFolderClick}
                className="px-1.5 py-0.5 rounded text-ink-300 hover:text-amber-300 hover:bg-ink-800/70 flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <FolderSync size={11} />
                <span>Smart Folder</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {isDesktop
                ? 'Tautkan folder lokal (impor otomatis)'
                : 'Impor seluruh folder dari perangkat'}
            </TooltipContent>
          </Tooltip>

          {/* Active folder actions */}
          {activeFolder && (
            <div className="ml-auto flex items-center gap-1 shrink-0 pl-2 border-l border-ink-800/80">
              {activeFolder.linkedPath && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      disabled={isSyncing}
                      onClick={handleSyncActiveFolder}
                      className="p-1 rounded text-amber-300 hover:bg-ink-800 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw size={11} className={clsx(isSyncing && 'animate-spin')} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Sinkronkan Smart Folder</TooltipContent>
                </Tooltip>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => {
                      setRenamingFolderId(activeFolder.id)
                      setRenameValue(activeFolder.name)
                    }}
                    className="p-1 rounded text-ink-400 hover:text-white hover:bg-ink-800 cursor-pointer"
                  >
                    <Pencil size={11} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Ubah nama folder</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          `Hapus folder "${activeFolder.name}"? Media di dalamnya tetap tersimpan.`,
                        )
                      ) {
                        deleteMediaFolder(activeFolder.id)
                      }
                    }}
                    className="p-1 rounded text-ink-400 hover:text-red-300 hover:bg-red-950/60 cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Hapus folder</TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      )}

      {uploadError && (
        <div className="px-4 py-1 bg-red-950/60 border-b border-red-800/50 text-[10px] text-red-300 flex items-center justify-between">
          <span className="truncate">{uploadError}</span>
          <button
            onClick={() => setUploadError(null)}
            className="text-red-400 hover:text-white shrink-0 ml-2 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Horizontal Scroll Thumbnail List */}
      {bottomHeight >= 60 && (
        <div className="flex-1 px-3 py-2 overflow-x-auto flex items-center gap-2.5 min-h-0">
          {filtered.length === 0 ? (
            <div className="text-[11px] text-ink-500 px-2">
              {activeFolder ? 'Folder kosong' : 'Tidak ada media'}
            </div>
          ) : (
            filtered.map(({ bg, isUser, userIndex }, idx) => {
              const active = isCurrentActive(bg)
              const isVideo = bg.kind === 'video'
              const currentFolderId = backgroundFolderId(bg) ?? ''

              return (
                <div
                  key={`${bg.kind}-${userIndex ?? idx}`}
                  onClick={() => setLiveBackgroundOverride(bg)}
                  title={'label' in bg && bg.label ? bg.label : undefined}
                  className={clsx(
                    'relative w-28 h-16 rounded-lg overflow-hidden border shrink-0 transition-all cursor-pointer group shadow-sm select-none',
                    active
                      ? 'border-amber-400 ring-2 ring-amber-400/50 scale-[1.03]'
                      : 'border-ink-800 hover:border-ink-600 hover:scale-[1.01]',
                  )}
                >
                  {/* Background Thumbnail Canvas */}
                  {isVideo ? (
                    <div className="w-full h-full bg-black relative flex items-center justify-center">
                      <video
                        src={bg.src}
                        autoPlay
                        playsInline
                        muted
                        loop
                        className="w-full h-full object-cover pointer-events-none opacity-80"
                      />
                      <div className="absolute inset-0 bg-black/20" />
                      <Film size={16} className="absolute text-white/90 drop-shadow" />
                    </div>
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{ background: backgroundCss(bg) }}
                    />
                  )}

                  {/* Active Indicator Overlay */}
                  {active && (
                    <div className="absolute top-1 right-1 bg-amber-400 text-ink-950 text-[7px] font-bold px-1.5 py-0.2 rounded shadow">
                      LIVE
                    </div>
                  )}

                  {/* Delete button for user-uploaded assets */}
                  {isUser && userIndex !== undefined && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        removeMediaAsset(userIndex)
                        if (active) setLiveBackgroundOverride(null)
                      }}
                      title="Hapus dari pustaka media"
                      className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity bg-red-950/80 hover:bg-red-800 text-red-200 p-0.5 rounded cursor-pointer"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}

                  {/* Move-to-folder selector on user assets when folders exist */}
                  {isUser && userIndex !== undefined && mediaFolders.length > 0 && (
                    <select
                      value={currentFolderId}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        e.stopPropagation()
                        moveMediaAssetToFolder(userIndex, e.target.value || undefined)
                      }}
                      title="Pindah ke folder"
                      className="absolute bottom-1 left-1 right-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity bg-ink-950/90 text-ink-100 text-[9px] rounded border border-ink-700/80 px-1 py-0.5 outline-none cursor-pointer truncate"
                    >
                      <option value="">Tanpa Folder</option>
                      {mediaFolders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
