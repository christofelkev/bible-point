import { useEffect, useRef, useState } from 'react'
import {
  X,
  Video,
  Type as TypeIcon,
  RotateCcw,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  FoldVertical,
  ArrowDownToLine,
  LayoutGrid,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { STAGE_LAYOUT_PRESETS } from '../../data/presets'
import type { StageBox } from '../../types/theme'
import { StageBackground } from '../stage/StageBackground'
import { Button, ColorField, Field, Segmented, Slider } from '../ui/controls'

type LayerKind = 'media' | 'text'
type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w'

interface Props {
  isOpen: boolean
  onClose: () => void
}

const DEFAULT_MEDIA_BOX: StageBox = { x: 0, y: 0, width: 100, height: 100 }
const DEFAULT_TEXT_BOX: StageBox = { x: 8, y: 8, width: 84, height: 84 }

const round1 = (val: number) => Math.round(val * 10) / 10
const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val))

/**
 * Interactive 16:9 ProPresenter-style visual stage editor.
 * Allows dragging and resizing both the Media/DSLR box and the Lyric/Text box,
 * plus live scaling of video and lyrics.
 */
export function StageEditorModal({ isOpen, onClose }: Props) {
  const theme = useAppStore((s) => s.theme)
  const patchLayout = useAppStore((s) => s.patchLayout)
  const liveBackgroundOverride = useAppStore((s) => s.liveBackgroundOverride)
  const liveSlide = useAppStore((s) => s.liveSlide)
  const liveVerses = useAppStore((s) => s.liveVerses)

  const [selectedLayer, setSelectedLayer] = useState<LayerKind>('text')
  const canvasRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    layer: LayerKind
    handle: DragHandle
    startX: number
    startY: number
    rect: DOMRect
    startBox: StageBox
  } | null>(null)

  const { layout, typography } = theme
  const mediaBox = layout.mediaBox ?? DEFAULT_MEDIA_BOX
  const textBox = layout.textBox ?? DEFAULT_TEXT_BOX
  const mediaScale = layout.mediaScale ?? 1
  const textScale = layout.textScale ?? 1
  const activeBg = liveBackgroundOverride ?? theme.background

  useEffect(() => {
    if (!isOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      const drag = dragRef.current
      if (!drag) return

      const dx = ((e.clientX - drag.startX) / drag.rect.width) * 100
      const dy = ((e.clientY - drag.startY) / drag.rect.height) * 100
      const sb = drag.startBox

      let next: StageBox
      if (drag.handle === 'move') {
        const x = clamp(round1(sb.x + dx), 0, 100 - sb.width)
        const y = clamp(round1(sb.y + dy), 0, 100 - sb.height)
        next = { ...sb, x, y }
      } else {
        let left = sb.x
        let top = sb.y
        let right = sb.x + sb.width
        let bottom = sb.y + sb.height

        if (drag.handle.includes('w')) left = clamp(round1(sb.x + dx), 0, right - 15)
        if (drag.handle.includes('e')) right = clamp(round1(sb.x + sb.width + dx), left + 15, 100)
        if (drag.handle.includes('n')) top = clamp(round1(sb.y + dy), 0, bottom - 12)
        if (drag.handle.includes('s')) bottom = clamp(round1(sb.y + sb.height + dy), top + 12, 100)

        next = {
          x: round1(left),
          y: round1(top),
          width: round1(right - left),
          height: round1(bottom - top),
        }
      }

      if (drag.layer === 'media') {
        patchLayout({ mediaBox: next })
      } else {
        patchLayout({ textBox: next })
      }
    }

    function onPointerUp() {
      dragRef.current = null
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [patchLayout])

  if (!isOpen) return null

  function startDrag(e: React.PointerEvent, layer: LayerKind, handle: DragHandle) {
    e.preventDefault()
    e.stopPropagation()
    setSelectedLayer(layer)
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    dragRef.current = {
      layer,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      startBox: layer === 'media' ? { ...mediaBox } : { ...textBox },
    }
  }

  const sampleLines =
    liveSlide?.lines && liveSlide.lines.length > 0
      ? liveSlide.lines
      : liveVerses.length > 0
        ? [liveVerses[0].text]
        : ['Kebaikan-Mu selalu menyertaiku', 'Selalu mengejarku sepanjang hidupku']

  const textBgMode = !layout.textBoxBackground
    ? 'none'
    : layout.textBoxBackground === '#000000' || layout.textBoxBackground === 'rgba(0,0,0,1)'
      ? 'solid'
      : 'scrim'

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] bg-ink-900 border border-ink-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-ink-800 flex items-center justify-between bg-ink-950/60">
          <div className="flex items-center gap-2.5">
            <LayoutGrid size={16} className="text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">
                Atur Stage & Posisi Layer (Ala ProPresenter)
              </h2>
              <p className="text-[11px] text-ink-400">
                Geser atau ubah ukuran kotak Video/DSLR dan kotak Lirik — perubahan langsung tayang di Preview & Proyektor.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => patchLayout(STAGE_LAYOUT_PRESETS[0].patch)}
              title="Kembalikan ke layout layar penuh standar"
            >
              <RotateCcw size={12} /> Reset Penuh
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg bg-ink-800 hover:bg-ink-700 text-ink-300 hover:text-white grid place-items-center transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Interactive 16:9 Canvas + Quick Presets */}
          <div className="flex-1 p-5 flex flex-col gap-4 overflow-y-auto bg-ink-950/40">
            {/* Preset bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-400 mr-1">
                Preset Stage:
              </span>
              {STAGE_LAYOUT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => patchLayout(preset.patch)}
                  className="px-2.5 py-1 rounded-md bg-ink-800 hover:bg-ink-700 border border-ink-700 text-[11px] font-medium text-ink-200 hover:text-white transition-colors cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>

            {/* 16:9 Canvas */}
            <div className="flex-1 flex items-center justify-center min-h-[260px]">
              <div
                ref={canvasRef}
                className="relative w-full max-w-3xl aspect-video rounded-xl overflow-hidden border border-ink-700 shadow-2xl select-none"
                style={{ containerType: 'size', backgroundColor: layout.backdropColor ?? '#000000' }}
              >
                {/* Live stage background inside mediaBox */}
                <StageBackground
                  background={activeBg}
                  overlay={theme.overlay}
                  layout={layout}
                  isPreview
                />

                {/* Safe-area & rule-of-thirds visual guides */}
                <div
                  aria-hidden
                  className="absolute inset-[5%] border border-dashed border-white/15 pointer-events-none z-10"
                />
                <div
                  aria-hidden
                  className="absolute inset-x-0 top-1/2 border-t border-white/10 pointer-events-none z-10"
                />
                <div
                  aria-hidden
                  className="absolute inset-y-0 left-1/2 border-l border-white/10 pointer-events-none z-10"
                />

                {/* Preview text inside textBox */}
                <div
                  className="absolute pointer-events-none flex flex-col overflow-hidden z-10"
                  style={{
                    left: `${textBox.x}%`,
                    top: `${textBox.y}%`,
                    width: `${textBox.width}%`,
                    height: `${textBox.height}%`,
                    background: layout.textBoxBackground || undefined,
                    borderRadius: layout.textBoxBackground ? '1.2cqh' : undefined,
                    justifyContent:
                      layout.verticalAlign === 'top'
                        ? 'flex-start'
                        : layout.verticalAlign === 'bottom'
                          ? 'flex-end'
                          : 'center',
                    alignItems:
                      layout.align === 'left'
                        ? 'flex-start'
                        : layout.align === 'right'
                          ? 'flex-end'
                          : 'center',
                    padding: `${Math.min(layout.padding, 6)}cqh ${Math.min(layout.padding, 6)}cqw`,
                    color: typography.color,
                    textAlign: layout.align,
                  }}
                >
                  <div
                    style={{
                      fontSize: `${typography.size * textScale}cqh`,
                      fontWeight: typography.weight,
                      lineHeight: typography.lineHeight,
                      textShadow:
                        typography.shadow > 0
                          ? `0 ${Math.round(typography.shadow * 0.25)}px ${typography.shadow}px rgba(0,0,0,0.55)`
                          : undefined,
                    }}
                  >
                    {sampleLines.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>

                {/* Draggable / Resizable Box: MEDIA / VIDEO */}
                <LayerOverlayBox
                  label={`Video / Media (${Math.round(mediaBox.width)}% × ${Math.round(mediaBox.height)}%)`}
                  box={mediaBox}
                  selected={selectedLayer === 'media'}
                  accent="sky"
                  zIndex={selectedLayer === 'media' ? 30 : 20}
                  onStartDrag={(e, handle) => startDrag(e, 'media', handle)}
                />

                {/* Draggable / Resizable Box: LYRICS / TEXT */}
                <LayerOverlayBox
                  label={`Lirik / Teks (${Math.round(textBox.width)}% × ${Math.round(textBox.height)}%)`}
                  box={textBox}
                  selected={selectedLayer === 'text'}
                  accent="amber"
                  zIndex={selectedLayer === 'text' ? 30 : 25}
                  onStartDrag={(e, handle) => startDrag(e, 'text', handle)}
                />
              </div>
            </div>
          </div>

          {/* Right: Layer Inspector */}
          <div className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-ink-800 bg-ink-900 overflow-y-auto p-4 space-y-4">
            {/* Layer Switcher */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedLayer('text')}
                className={clsx(
                  'py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                  selectedLayer === 'text'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-ink-950 border-ink-800 text-ink-400 hover:text-white',
                )}
              >
                <TypeIcon size={13} />
                <span>Layer Lirik</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedLayer('media')}
                className={clsx(
                  'py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                  selectedLayer === 'media'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-ink-950 border-ink-800 text-ink-400 hover:text-white',
                )}
              >
                <Video size={13} />
                <span>Layer Video</span>
              </button>
            </div>

            {selectedLayer === 'media' ? (
              <div className="space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Pengaturan Kotak Video / DSLR
                </div>

                <Field label="Scale Video" hint="zoom">
                  <Slider
                    value={Math.round(mediaScale * 100)}
                    min={50}
                    max={250}
                    step={5}
                    suffix="%"
                    onChange={(pct) => patchLayout({ mediaScale: pct / 100 })}
                  />
                </Field>
                <Field label="Geser Kiri/Kn">
                  <Slider
                    value={layout.mediaOffsetX ?? 0}
                    min={-50}
                    max={50}
                    step={1}
                    suffix="%"
                    onChange={(mediaOffsetX) => patchLayout({ mediaOffsetX })}
                  />
                </Field>
                <Field label="Geser Atas/Bw">
                  <Slider
                    value={layout.mediaOffsetY ?? 0}
                    min={-50}
                    max={50}
                    step={1}
                    suffix="%"
                    onChange={(mediaOffsetY) => patchLayout({ mediaOffsetY })}
                  />
                </Field>
                <Field label="Warna Stage" hint="latar luar">
                  <ColorField
                    value={layout.backdropColor ?? '#000000'}
                    onChange={(backdropColor) => patchLayout({ backdropColor })}
                  />
                </Field>

                <div className="pt-2 border-t border-ink-800 space-y-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                    Koordinat Kotak Video
                  </div>
                  <Field label="Posisi X">
                    <Slider
                      value={Math.round(mediaBox.x)}
                      min={0}
                      max={Math.round(100 - mediaBox.width)}
                      suffix="%"
                      onChange={(x) => patchLayout({ mediaBox: { ...mediaBox, x } })}
                    />
                  </Field>
                  <Field label="Posisi Y">
                    <Slider
                      value={Math.round(mediaBox.y)}
                      min={0}
                      max={Math.round(100 - mediaBox.height)}
                      suffix="%"
                      onChange={(y) => patchLayout({ mediaBox: { ...mediaBox, y } })}
                    />
                  </Field>
                  <Field label="Lebar">
                    <Slider
                      value={Math.round(mediaBox.width)}
                      min={15}
                      max={100}
                      suffix="%"
                      onChange={(width) =>
                        patchLayout({
                          mediaBox: {
                            ...mediaBox,
                            width,
                            x: Math.min(mediaBox.x, 100 - width),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field label="Tinggi">
                    <Slider
                      value={Math.round(mediaBox.height)}
                      min={12}
                      max={100}
                      suffix="%"
                      onChange={(height) =>
                        patchLayout({
                          mediaBox: {
                            ...mediaBox,
                            height,
                            y: Math.min(mediaBox.y, 100 - height),
                          },
                        })
                      }
                    />
                  </Field>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Pengaturan Kotak Lirik / Ayat
                </div>

                <Field label="Scale Lirik" hint="pengali ukuran">
                  <Slider
                    value={Math.round(textScale * 100)}
                    min={50}
                    max={200}
                    step={5}
                    suffix="%"
                    onChange={(pct) => patchLayout({ textScale: pct / 100 })}
                  />
                </Field>

                <Field label="Bar Lirik" hint="strip latar">
                  <Segmented
                    value={textBgMode}
                    onChange={(mode) => {
                      if (mode === 'none') patchLayout({ textBoxBackground: undefined })
                      else if (mode === 'scrim') patchLayout({ textBoxBackground: 'rgba(0, 0, 0, 0.68)' })
                      else patchLayout({ textBoxBackground: '#000000' })
                    }}
                    options={[
                      { value: 'none', label: 'Bening' },
                      { value: 'scrim', label: 'Gelap' },
                      { value: 'solid', label: 'Hitam' },
                    ]}
                  />
                </Field>

                <Field label="Rata teks">
                  <Segmented
                    value={layout.align}
                    onChange={(align) => patchLayout({ align })}
                    options={[
                      { value: 'left', label: <AlignLeft size={13} />, title: 'Rata kiri' },
                      { value: 'center', label: <AlignCenter size={13} />, title: 'Rata tengah' },
                      { value: 'right', label: <AlignRight size={13} />, title: 'Rata kanan' },
                    ]}
                  />
                </Field>

                <Field label="Posisi teks">
                  <Segmented
                    value={layout.verticalAlign}
                    onChange={(verticalAlign) => patchLayout({ verticalAlign })}
                    options={[
                      { value: 'top', label: <ArrowUpToLine size={13} />, title: 'Atas' },
                      { value: 'middle', label: <FoldVertical size={13} />, title: 'Tengah' },
                      { value: 'bottom', label: <ArrowDownToLine size={13} />, title: 'Bawah' },
                    ]}
                  />
                </Field>

                <div className="pt-2 border-t border-ink-800 space-y-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
                    Koordinat Kotak Lirik
                  </div>
                  <Field label="Posisi X">
                    <Slider
                      value={Math.round(textBox.x)}
                      min={0}
                      max={Math.round(100 - textBox.width)}
                      suffix="%"
                      onChange={(x) => patchLayout({ textBox: { ...textBox, x } })}
                    />
                  </Field>
                  <Field label="Posisi Y">
                    <Slider
                      value={Math.round(textBox.y)}
                      min={0}
                      max={Math.round(100 - textBox.height)}
                      suffix="%"
                      onChange={(y) => patchLayout({ textBox: { ...textBox, y } })}
                    />
                  </Field>
                  <Field label="Lebar">
                    <Slider
                      value={Math.round(textBox.width)}
                      min={15}
                      max={100}
                      suffix="%"
                      onChange={(width) =>
                        patchLayout({
                          textBox: {
                            ...textBox,
                            width,
                            x: Math.min(textBox.x, 100 - width),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field label="Tinggi">
                    <Slider
                      value={Math.round(textBox.height)}
                      min={12}
                      max={100}
                      suffix="%"
                      onChange={(height) =>
                        patchLayout({
                          textBox: {
                            ...textBox,
                            height,
                            y: Math.min(textBox.y, 100 - height),
                          },
                        })
                      }
                    />
                  </Field>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function LayerOverlayBox({
  label,
  box,
  selected,
  accent,
  zIndex,
  onStartDrag,
}: {
  label: string
  box: StageBox
  selected: boolean
  accent: 'sky' | 'amber'
  zIndex: number
  onStartDrag: (e: React.PointerEvent, handle: DragHandle) => void
}) {
  const borderClass =
    accent === 'sky'
      ? selected
        ? 'border-sky-400 bg-sky-500/10'
        : 'border-sky-400/45 hover:border-sky-400/80'
      : selected
        ? 'border-amber-400 bg-amber-500/10'
        : 'border-amber-400/45 hover:border-amber-400/80'

  const tagClass =
    accent === 'sky'
      ? 'bg-sky-500 text-ink-950'
      : 'bg-amber-400 text-ink-950'

  const handleClass =
    accent === 'sky'
      ? 'bg-sky-400 border-ink-950'
      : 'bg-amber-400 border-ink-950'

  const handles: Array<{ id: DragHandle; pos: string; cursor: string }> = [
    { id: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
    { id: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
    { id: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
    { id: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
    { id: 'n', pos: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { id: 's', pos: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { id: 'w', pos: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
    { id: 'e', pos: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  ]

  return (
    <div
      style={{
        left: `${box.x}%`,
        top: `${box.y}%`,
        width: `${box.width}%`,
        height: `${box.height}%`,
        zIndex,
      }}
      onPointerDown={(e) => onStartDrag(e, 'move')}
      className={clsx(
        'absolute border-2 cursor-move transition-colors',
        borderClass,
      )}
    >
      <span
        className={clsx(
          'absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider shadow pointer-events-none',
          tagClass,
        )}
      >
        {label}
      </span>

      {selected &&
        handles.map((h) => (
          <div
            key={h.id}
            style={{ cursor: h.cursor }}
            onPointerDown={(e) => onStartDrag(e, h.id)}
            className={clsx(
              'absolute w-3 h-3 rounded-full border-2 shadow-sm',
              h.pos,
              handleClass,
            )}
          />
        ))}
    </div>
  )
}
