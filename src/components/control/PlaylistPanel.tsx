import { ChevronDown, ChevronUp, ListMusic, Play, Trash2, Music, BookOpen, Presentation, RotateCcw, Type } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { FONT_OPTIONS } from '../../data/presets'
import type { SongPlacementPreset } from '../../types/song'
import { Button } from '../ui/button'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'

/**
 * The service order: verses, songs, and presentation decks queued ahead of time
 * so the operator is not searching mid-service. Each entry remembers its theme.
 */
export function PlaylistPanel() {
  const playlist = useAppStore((s) => s.playlist)
  const activePlaylistId = useAppStore((s) => s.activePlaylistId)
  const projectPlaylistItem = useAppStore((s) => s.projectPlaylistItem)
  const removeFromPlaylist = useAppStore((s) => s.removeFromPlaylist)
  const movePlaylistItem = useAppStore((s) => s.movePlaylistItem)
  const updatePlaylistItemTypography = useAppStore((s) => s.updatePlaylistItemTypography)
  const resetPlaylistItemTypography = useAppStore((s) => s.resetPlaylistItemTypography)
  const clearPlaylist = useAppStore((s) => s.clearPlaylist)
  const themes = useAppStore((s) => s.themes)
  const activeTheme = useAppStore((s) => s.theme)

  if (playlist.length === 0) {
    return (
      <div className="flex-1 grid place-items-center px-8 text-center">
        <div>
          <ListMusic size={24} className="mx-auto text-ink-600 mb-3" />
          <p className="text-xs text-ink-300">Antrian masih kosong</p>
          <p className="mt-1.5 text-[11px] text-ink-400 leading-relaxed">
            Tambahkan ayat Alkitab, lagu, atau slide presentasi dari workspace untuk
            menyusun rundown ibadah Minggu sebelum mulai.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-ink-800">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
          {playlist.length} item rundown
        </span>
        <Button size="sm" variant="ghost" onClick={clearPlaylist}>
          <Trash2 size={11} /> Kosongkan
        </Button>
      </div>

      <ol className="flex-1 overflow-y-auto p-2 space-y-1">
        {playlist.map((item, index) => {
          const active = item.id === activePlaylistId
          const isPresentation = item.kind === 'presentation'
          const isSong = item.kind === 'song'
          const itemTheme = item.themeId ? themes.find((t) => t.id === item.themeId) : undefined
          const themeName = itemTheme?.name
          const baseTypography = itemTheme?.typography ?? activeTheme.typography
          const baseLayout = itemTheme?.layout ?? activeTheme.layout
          const currentFontFamily = item.typographyOverride?.fontFamily ?? baseTypography.fontFamily
          const currentFontSize = item.typographyOverride?.size ?? baseTypography.size
          const currentUppercase = item.typographyOverride?.uppercase ?? baseTypography.uppercase
          const currentPlacement: 'top' | 'middle' | 'bottom' =
            item.typographyOverride?.placementPreset && item.typographyOverride.placementPreset !== 'default'
              ? item.typographyOverride.placementPreset
              : (item.typographyOverride?.verticalAlign ?? baseLayout.verticalAlign ?? 'middle')
          const hasTypographyOverride = Boolean(
            item.typographyOverride &&
              (item.typographyOverride.fontFamily !== undefined ||
                item.typographyOverride.size !== undefined ||
                item.typographyOverride.uppercase !== undefined ||
                item.typographyOverride.align !== undefined ||
                item.typographyOverride.verticalAlign !== undefined ||
                item.typographyOverride.placementPreset !== undefined),
          )

          return (
            <li
              key={item.id}
              className={clsx(
                'group rounded-lg border transition-colors',
                active
                  ? 'bg-amber-500/10 border-amber-500/40 ring-1 ring-amber-500/30'
                  : 'bg-ink-900 border-ink-800 hover:border-ink-700',
              )}
            >
              <div className="flex items-center gap-2 px-2.5 py-2">
                <span className="w-4 shrink-0 text-[10px] tabular-nums text-ink-400">{index + 1}</span>

                <div className="shrink-0">
                  {isPresentation ? (
                    <div className="w-6 h-6 rounded bg-purple-400/15 border border-purple-400/30 flex items-center justify-center text-purple-400">
                      <Presentation size={11} />
                    </div>
                  ) : isSong ? (
                    <div className="w-6 h-6 rounded bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                      <Music size={11} />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded bg-blue-400/15 border border-blue-400/30 flex items-center justify-center text-blue-400">
                      <BookOpen size={11} />
                    </div>
                  )}
                </div>

                <button
                  onClick={() => projectPlaylistItem(item.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={clsx('text-xs font-semibold truncate', active ? 'text-amber-300' : 'text-white')}>
                      {item.label}
                    </span>
                    <span
                      className={clsx(
                        'text-[8px] font-bold uppercase tracking-wider px-1 py-0.2 rounded border',
                        isPresentation
                          ? 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                          : isSong
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            : 'bg-blue-500/10 text-blue-300 border-blue-500/30',
                      )}
                    >
                      {isPresentation ? 'Presentasi' : isSong ? 'Lagu' : 'Alkitab'}
                    </span>
                  </div>
                  <div className="text-[10px] text-ink-400 truncate mt-0.5">
                    {isPresentation
                      ? `${item.artist ? `${item.artist} · ` : ''}${item.slides?.length ?? 0} slide`
                      : isSong
                        ? `${item.artist ? `${item.artist} · ` : ''}${item.slides?.length ?? 0} slide`
                        : `${item.verses?.length ?? 0} ayat${themeName ? ` · ${themeName}` : ''}`}
                  </div>
                </button>

                <div className="shrink-0 flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <IconButton title="Naik" onClick={() => movePlaylistItem(item.id, -1)}>
                    <ChevronUp size={12} />
                  </IconButton>
                  <IconButton title="Turun" onClick={() => movePlaylistItem(item.id, 1)}>
                    <ChevronDown size={12} />
                  </IconButton>
                  <IconButton title="Hapus" onClick={() => removeFromPlaylist(item.id)}>
                    <Trash2 size={11} />
                  </IconButton>
                </div>

                <IconButton title="Tayangkan" onClick={() => projectPlaylistItem(item.id)}>
                  <Play size={12} className={active ? 'text-amber-400 fill-current' : 'text-brand-400'} />
                </IconButton>
              </div>

              {isSong && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="px-2.5 pb-2 pt-1.5 space-y-1.5 border-t border-ink-800/60"
                >
                  <div className="flex items-center gap-1.5">
                    <Type size={11} className="text-ink-500 shrink-0" />
                    <select
                      aria-label={`Font untuk ${item.label}`}
                      title="Ubah font khusus lagu ini di playlist"
                      value={currentFontFamily}
                      onChange={(e) => {
                        const val = e.target.value
                        if (baseTypography.fontSrc && val === baseTypography.fontFamily) {
                          updatePlaylistItemTypography(item.id, {
                            fontFamily: val,
                            fontSrc: baseTypography.fontSrc,
                            fontPath: baseTypography.fontPath,
                          })
                        } else {
                          updatePlaylistItemTypography(item.id, {
                            fontFamily: val,
                            fontSrc: undefined,
                            fontPath: undefined,
                          })
                        }
                      }}
                      className="flex-1 min-w-0 h-6 px-1.5 rounded bg-ink-950 border border-ink-800 text-[11px] text-ink-200 focus:outline-none focus:border-ink-600 cursor-pointer"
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

                    <div className="shrink-0 flex items-center rounded-md bg-ink-950 border border-ink-800 overflow-hidden">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={currentFontSize <= 2.0}
                            onClick={() => {
                              const nextSize = Math.max(2.0, Math.round((currentFontSize - 0.4) * 10) / 10)
                              updatePlaylistItemTypography(item.id, { size: nextSize })
                            }}
                            className="h-6 rounded-none px-1.5 font-bold"
                          >
                            A-
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Kecilkan ukuran font</TooltipContent>
                      </Tooltip>
                      <span
                        title="Ukuran font (% tinggi layar)"
                        className={clsx(
                          'px-1.5 text-[10px] tabular-nums border-x border-ink-800 select-none leading-6',
                          item.typographyOverride?.size !== undefined
                            ? 'text-amber-300 font-semibold'
                            : 'text-ink-400',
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
                              updatePlaylistItemTypography(item.id, { size: nextSize })
                            }}
                            className="h-6 rounded-none px-1.5 font-bold"
                          >
                            A+
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Besarkan ukuran font</TooltipContent>
                      </Tooltip>
                    </div>

                    {hasTypographyOverride && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => resetPlaylistItemTypography(item.id)}
                            className="shrink-0 text-ink-400 hover:text-amber-300"
                          >
                            <RotateCcw size={11} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Reset gaya ke default tema</TooltipContent>
                      </Tooltip>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant={currentUppercase ? 'default' : 'outline'}
                          size="xs"
                          aria-pressed={currentUppercase}
                          onClick={() =>
                            updatePlaylistItemTypography(item.id, { uppercase: !currentUppercase })
                          }
                          className={clsx(
                            'h-6 px-2 font-bold tracking-wider',
                            currentUppercase &&
                              'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 hover:text-amber-200',
                          )}
                        >
                          AA
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Huruf Kapital Semua (All Caps)</TooltipContent>
                    </Tooltip>

                    <ToggleGroup
                      type="single"
                      size="sm"
                      value={currentPlacement}
                      onValueChange={(val) => {
                        if (val) {
                          updatePlaylistItemTypography(item.id, {
                            placementPreset: val as SongPlacementPreset,
                          })
                        }
                      }}
                      className="flex-1 justify-end"
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <ToggleGroupItem
                            value="top"
                            aria-label="Posisi Atas"
                            className="flex-1 h-5 px-1.5 text-[10px] data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                          >
                            Atas
                          </ToggleGroupItem>
                        </TooltipTrigger>
                        <TooltipContent>Posisi Atas (aman kamera DSLR)</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <ToggleGroupItem
                            value="middle"
                            aria-label="Posisi Tengah"
                            className="flex-1 h-5 px-1.5 text-[10px] data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                          >
                            Tengah
                          </ToggleGroupItem>
                        </TooltipTrigger>
                        <TooltipContent>Posisi Tengah Standar</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <ToggleGroupItem
                            value="bottom"
                            aria-label="Posisi Bawah"
                            className="flex-1 h-5 px-1.5 text-[10px] data-[state=on]:bg-amber-500/20 data-[state=on]:text-amber-300"
                          >
                            Bawah
                          </ToggleGroupItem>
                        </TooltipTrigger>
                        <TooltipContent>Lower-Third Bawah (WL tetap terlihat)</TooltipContent>
                      </Tooltip>
                    </ToggleGroup>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function IconButton({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="h-6 w-6 grid place-items-center rounded text-ink-400 hover:text-white hover:bg-ink-800 transition-colors"
    >
      {children}
    </button>
  )
}
