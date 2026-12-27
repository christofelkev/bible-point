import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine,
  FoldVertical, Save, Upload, Palette, Trash2, X, Share, FolderInput, Type as TypeIcon,
  RefreshCw, Sliders, Video, Image as ImageIcon, LayoutTemplate, Sparkles,
} from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { FONT_OPTIONS, GRADIENT_SWATCHES, STAGE_LAYOUT_PRESETS } from '../../data/presets'
import { backgroundCss } from '../stage/StageBackground'
import {
  Button, ColorField, Field, Section, Segmented, Select, Slider, Toggle,
} from '../ui/controls'
import { importBackgroundFile, importFontFile } from '../../services/media'
import { listCameraDevices, type CameraDeviceInfo } from '../../services/camera'
import { StageEditorModal } from './StageEditorModal'

/** Everything that shapes the look of the output, grouped by what it affects. */
export function DesignPanel() {
  const theme = useAppStore((s) => s.theme)
  const themes = useAppStore((s) => s.themes)
  const activeThemeId = useAppStore((s) => s.activeThemeId)
  const applyTheme = useAppStore((s) => s.applyTheme)
  const saveThemeAsPreset = useAppStore((s) => s.saveThemeAsPreset)
  const deleteTheme = useAppStore((s) => s.deleteTheme)
  const exportThemePresets = useAppStore((s) => s.exportThemePresets)
  const importThemePresets = useAppStore((s) => s.importThemePresets)
  const setBackground = useAppStore((s) => s.setBackground)
  const patchTypography = useAppStore((s) => s.patchTypography)
  const patchLayout = useAppStore((s) => s.patchLayout)
  const patchOverlay = useAppStore((s) => s.patchOverlay)
  const patchTransition = useAppStore((s) => s.patchTransition)

  const fileRef = useRef<HTMLInputElement>(null)
  const fontRef = useRef<HTMLInputElement>(null)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [presetNote, setPresetNote] = useState<string | null>(null)
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([])
  const [loadingCameras, setLoadingCameras] = useState(false)
  const [stageEditorOpen, setStageEditorOpen] = useState(false)
  const { background, overlay, typography: type, layout, transition } = theme

  const refreshCameras = useCallback(async () => {
    setLoadingCameras(true)
    try {
      const list = await listCameraDevices()
      setCameras(list)
      return list
    } finally {
      setLoadingCameras(false)
    }
  }, [])

  useEffect(() => {
    if (background.kind !== 'camera' || cameras.length > 0) return
    let cancelled = false
    void listCameraDevices().then((list) => {
      if (!cancelled) setCameras(list)
    })
    return () => {
      cancelled = true
    }
  }, [background.kind, cameras.length])

  /**
   * On desktop the file is copied into app storage so the theme still finds it
   * after a restart; in the browser it can only be a temporary object URL.
   * Either way the service decides, and this only has to report a failure.
   */
  async function onPickBackground(file: File | undefined) {
    if (!file) return
    setMediaError(null)
    try {
      setBackground(await importBackgroundFile(file))
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : String(error))
    }
  }

  async function onPickFont(file: File | undefined) {
    if (!file) return
    setMediaError(null)
    try {
      patchTypography(await importFontFile(file))
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : String(error))
    }
  }

  /**
   * Image and video are one choice to the operator — they pick a file and the
   * app works out which it is — so the picker collapses them into "Media".
   */
  type BackgroundChoice = 'solid' | 'gradient' | 'media' | 'camera'
  const backgroundChoice: BackgroundChoice =
    background.kind === 'image' || background.kind === 'video' ? 'media' : background.kind

  function switchBackgroundKind(choice: BackgroundChoice) {
    if (choice === backgroundChoice) return
    if (choice === 'solid') setBackground({ kind: 'solid', color: '#0b1224' })
    else if (choice === 'gradient') {
      setBackground({
        kind: 'gradient', shape: 'linear', angle: 160,
        stops: [{ color: '#0b1224', at: 0 }, { color: '#1c2b52', at: 100 }],
      })
    } else if (choice === 'camera') {
      void refreshCameras().then((list) => {
        const first = list[0]
        setBackground({
          kind: 'camera',
          deviceId: first?.deviceId ?? '',
          label: first?.label,
          fit: 'cover',
        })
      })
    } else fileRef.current?.click()
  }

  return (
    <div className="flex-1 overflow-y-auto bg-ink-950/60 p-2.5 space-y-2.5">
      <Section
        title="Preset"
        icon={<Palette size={13} />}
        accent="brand"
        action={
          <div className="flex items-center gap-0.5">
            <Button
              size="sm"
              variant="ghost"
              title="Bagikan preset ke komputer lain"
              onClick={async () => {
                setPresetNote(null)
                try {
                  const path = await exportThemePresets()
                  if (path) setPresetNote(`Preset disimpan ke ${path}`)
                } catch (e) {
                  setPresetNote(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              <Share size={11} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Muat preset dari berkas"
              onClick={async () => {
                setPresetNote(null)
                try {
                  const result = await importThemePresets()
                  if (result) {
                    setPresetNote(
                      `${result.added} preset dimuat` +
                        (result.skipped > 0 ? `, ${result.skipped} dilewati` : ''),
                    )
                  }
                } catch (e) {
                  setPresetNote(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              <FolderInput size={11} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const name = window.prompt('Nama preset baru', `${theme.name} Copy`)
                if (name?.trim()) saveThemeAsPreset(name.trim())
              }}
            >
              <Save size={11} /> Simpan
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-1.5">
          {themes.map((t) => (
            <div
              key={t.id}
              className={clsx(
                'group relative h-[52px] rounded-lg overflow-hidden border-2 transition-colors',
                t.id === activeThemeId ? 'border-brand-500' : 'border-transparent hover:border-ink-600',
              )}
            >
              <button
                onClick={() => applyTheme(t.id)}
                title={t.name}
                className="absolute inset-0 w-full h-full"
              >
                <span className="absolute inset-0" style={{ background: backgroundCss(t.background) }} />
                <span
                  className="absolute inset-0 grid place-items-center text-[13px] font-semibold"
                  style={{ color: t.typography.color, textShadow: '0 1px 4px rgba(0,0,0,.5)' }}
                >
                  Aa
                </span>
                <span className="absolute inset-x-0 bottom-0 bg-black/55 text-[8px] text-white/85 py-px truncate px-1">
                  {t.name}
                </span>
              </button>

              {/* Saved presets now survive restarts, so they need a way out.
                  Built-ins have none — deleting one would only bring it back. */}
              {!t.builtin && (
                <button
                  title={`Hapus preset ${t.name}`}
                  onClick={() => {
                    if (window.confirm(`Hapus preset "${t.name}"?`)) deleteTheme(t.id)
                  }}
                  className="absolute top-0.5 right-0.5 h-5 w-5 grid place-items-center rounded bg-black/60 text-white/70
                             opacity-0 group-hover:opacity-100 hover:bg-red-500/80 hover:text-white transition-opacity"
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          ))}
        </div>

        {presetNote && (
          <p className="text-[10px] leading-relaxed text-ink-400 break-all">{presetNote}</p>
        )}
      </Section>

      <Section title="Background" icon={<ImageIcon size={13} />} accent="sky">
        <Field label="Jenis">
          <Segmented
            value={backgroundChoice}
            onChange={switchBackgroundKind}
            options={[
              { value: 'solid', label: 'Solid' },
              { value: 'gradient', label: 'Gradien' },
              { value: 'media', label: 'Media' },
              { value: 'camera', label: 'DSLR' },
            ]}
          />
        </Field>

        {background.kind === 'solid' && (
          <Field label="Warna">
            <ColorField value={background.color} onChange={(color) => setBackground({ kind: 'solid', color })} />
          </Field>
        )}

        {background.kind === 'gradient' && (
          <>
            <div className="grid grid-cols-4 gap-1.5">
              {GRADIENT_SWATCHES.map((g) => (
                <button
                  key={g.name}
                  title={g.name}
                  onClick={() => setBackground({ kind: 'gradient', shape: 'linear', angle: g.angle, stops: g.stops })}
                  className="h-8 rounded-md border border-ink-800 hover:border-ink-600 transition-colors"
                  style={{ background: `linear-gradient(${g.angle}deg, ${g.stops.map((s) => `${s.color} ${s.at}%`).join(', ')})` }}
                />
              ))}
            </div>
            <Field label="Bentuk">
              <Segmented
                value={background.shape}
                onChange={(shape) => setBackground({ ...background, shape })}
                options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }]}
              />
            </Field>
            {background.shape === 'linear' && (
              <Field label="Sudut">
                <Slider
                  value={background.angle} min={0} max={360} suffix="°"
                  onChange={(angle) => setBackground({ ...background, angle })}
                />
              </Field>
            )}
            {background.stops.map((stop, i) => (
              <Field key={i} label={i === 0 ? 'Warna awal' : i === background.stops.length - 1 ? 'Warna akhir' : `Warna ${i + 1}`}>
                <ColorField
                  value={stop.color}
                  onChange={(color) => {
                    const stops = background.stops.map((s, j) => (j === i ? { ...s, color } : s))
                    setBackground({ ...background, stops })
                  }}
                />
              </Field>
            ))}
          </>
        )}

        {(background.kind === 'image' || background.kind === 'video') && (
          <>
            <div className="relative h-24 rounded-lg overflow-hidden border border-ink-800 bg-black">
              {background.kind === 'video' ? (
                <video
                  src={background.src}
                  className="absolute inset-0 w-full h-full"
                  style={{ objectFit: background.fit }}
                  autoPlay loop muted playsInline
                />
              ) : (
                <div className="absolute inset-0" style={{ background: backgroundCss(background) }} />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-black/60 text-[10px] text-white/80 px-2 py-1 truncate">
                {background.kind === 'video' ? '🎬 ' : ''}
                {background.label ?? 'Media kustom'}
              </span>
            </div>
            <Field label="Isi bingkai">
              <Segmented
                value={background.fit}
                onChange={(fit) => setBackground({ ...background, fit })}
                options={[{ value: 'cover', label: 'Penuhi' }, { value: 'contain', label: 'Muat' }]}
              />
            </Field>
          </>
        )}

        {background.kind === 'camera' && (
          <>
            <Field label="Kamera">
              <div className="flex-1 min-w-0 flex items-center gap-1.5">
                <Select
                  className="flex-1 min-w-0 h-7"
                  value={background.deviceId}
                  onChange={(deviceId) => {
                    const found = cameras.find((c) => c.deviceId === deviceId)
                    setBackground({
                      ...background,
                      deviceId,
                      label: found?.label,
                    })
                  }}
                  options={
                    cameras.length > 0
                      ? cameras.map((c) => ({ value: c.deviceId, label: c.label }))
                      : [{ value: background.deviceId, label: background.label || 'Mendeteksi kamera...' }]
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  title="Muat ulang daftar kamera / capture card"
                  onClick={() => void refreshCameras()}
                >
                  <RefreshCw size={11} className={loadingCameras ? 'animate-spin' : ''} />
                </Button>
              </div>
            </Field>
            <Field label="Isi bingkai">
              <Segmented
                value={background.fit}
                onChange={(fit) => setBackground({ ...background, fit })}
                options={[{ value: 'cover', label: 'Penuhi' }, { value: 'contain', label: 'Muat' }]}
              />
            </Field>
            <Field label="Balik (Mirror)">
              <Toggle
                checked={Boolean(background.mirror)}
                onChange={(mirror) => setBackground({ ...background, mirror })}
              />
            </Field>
            <Field label="Fokus Output" hint="driver eksklusif">
              <Toggle
                checked={Boolean(background.outputOnly)}
                onChange={(outputOnly) => setBackground({ ...background, outputOnly })}
              />
            </Field>
            <p className="text-[10px] leading-relaxed text-ink-400 flex items-start gap-1.5">
              <Video size={11} className="shrink-0 mt-0.5 text-sky-400" />
              <span>
                Hubungkan DSLR via Capture Card / Webcam Utility. Aktifkan <b>Fokus Output</b> bila
                kamera gagal terbuka di dua jendela sekaligus.
              </span>
            </p>
          </>
        )}

        <Button variant="solid" size="sm" className="w-full" onClick={() => fileRef.current?.click()}>
          <Upload size={12} /> Unggah gambar atau video
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/mp4,video/webm"
          className="hidden"
          onChange={(e) => { void onPickBackground(e.target.files?.[0]); e.target.value = '' }}
        />

        {mediaError && (
          <p className="text-[10px] leading-relaxed text-red-300">{mediaError}</p>
        )}

        {(background.kind === 'image' || background.kind === 'video') && !background.path && (
          <p className="text-[10px] leading-relaxed text-ink-400">
            Di mode browser berkas tidak ikut tersimpan. Jalankan aplikasi desktop
            agar background bertahan setelah aplikasi ditutup.
          </p>
        )}

        <Field label="Gelapkan" hint="scrim hitam">
          <Slider value={overlay.dim} min={0} max={0.85} step={0.05} onChange={(dim) => patchOverlay({ dim })} />
        </Field>
        <Field label="Blur">
          <Slider value={overlay.blur} min={0} max={40} suffix="px" onChange={(blur) => patchOverlay({ blur })} />
        </Field>
      </Section>

      <Section title="Tipografi" icon={<TypeIcon size={13} />} accent="violet">
        <Field label="Font">
          {type.fontSrc ? (
            <div className="flex-1 flex items-center gap-2 min-w-0">
              <span
                className="flex-1 min-w-0 h-7 px-2 rounded-md bg-ink-900 border border-ink-800 text-xs text-white flex items-center truncate"
                title={type.fontFamily}
                style={{ fontFamily: `"${type.fontFamily}", sans-serif` }}
              >
                {type.fontFamily}
              </span>
              <Button
                size="sm"
                variant="ghost"
                title="Kembali ke font bawaan"
                onClick={() =>
                  patchTypography({ fontFamily: 'Inter', fontSrc: undefined, fontPath: undefined })
                }
              >
                <X size={12} />
              </Button>
            </div>
          ) : (
            <Select
              className="flex-1 h-7"
              value={type.fontFamily}
              onChange={(fontFamily) => patchTypography({ fontFamily })}
              options={FONT_OPTIONS.map((f) => ({ value: f.value, label: f.label }))}
            />
          )}
        </Field>

        <Button variant="solid" size="sm" className="w-full" onClick={() => fontRef.current?.click()}>
          <Upload size={12} /> Unggah font sendiri
        </Button>
        <input
          ref={fontRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={(e) => { void onPickFont(e.target.files?.[0]); e.target.value = '' }}
        />
        <Field label="Ukuran" hint="% tinggi layar">
          <Slider value={type.size} min={2} max={14} step={0.1} onChange={(size) => patchTypography({ size })} />
        </Field>
        <Field label="Ketebalan">
          <Slider value={type.weight} min={300} max={900} step={100} onChange={(weight) => patchTypography({ weight })} />
        </Field>
        <Field label="Warna">
          <ColorField value={type.color} onChange={(color) => patchTypography({ color })} />
        </Field>
        <Field label="Jarak baris">
          <Slider value={type.lineHeight} min={0.9} max={2.2} step={0.05} onChange={(lineHeight) => patchTypography({ lineHeight })} />
        </Field>
        <Field label="Jarak huruf">
          <Slider value={type.letterSpacing} min={-3} max={12} step={0.5} suffix="px" onChange={(letterSpacing) => patchTypography({ letterSpacing })} />
        </Field>
        <Field label="Bayangan">
          <Slider value={type.shadow} min={0} max={40} suffix="px" onChange={(shadow) => patchTypography({ shadow })} />
        </Field>
        <Field label="Garis tepi">
          <Slider value={type.outline} min={0} max={6} step={0.5} suffix="px" onChange={(outline) => patchTypography({ outline })} />
        </Field>
        {type.outline > 0 && (
          <Field label="Warna tepi">
            <ColorField value={type.outlineColor} onChange={(outlineColor) => patchTypography({ outlineColor })} />
          </Field>
        )}
        <Field label="HURUF BESAR">
          <Toggle checked={type.uppercase} onChange={(uppercase) => patchTypography({ uppercase })} />
        </Field>
      </Section>

      <Section
        title="Tata Letak Stage"
        icon={<LayoutTemplate size={13} />}
        accent="emerald"
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStageEditorOpen(true)}
            title="Buka editor visual drag & resize kotak Video dan Lirik"
          >
            <Sliders size={11} /> Atur Stage
          </Button>
        }
      >
        <div className="flex flex-wrap gap-1">
          {STAGE_LAYOUT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.description}
              onClick={() => patchLayout(preset.patch)}
              className="px-2 py-1 rounded bg-ink-900 hover:bg-ink-800 border border-ink-800 hover:border-ink-600 text-[10px] font-medium text-ink-300 hover:text-white transition-colors cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>

        <Field label="Scale Video" hint="zoom media">
          <Slider
            value={Math.round((layout.mediaScale ?? 1) * 100)}
            min={50}
            max={250}
            step={5}
            suffix="%"
            onChange={(pct) => patchLayout({ mediaScale: pct / 100 })}
          />
        </Field>
        <Field label="Scale Lirik" hint="pengali teks">
          <Slider
            value={Math.round((layout.textScale ?? 1) * 100)}
            min={50}
            max={200}
            step={5}
            suffix="%"
            onChange={(pct) => patchLayout({ textScale: pct / 100 })}
          />
        </Field>
        <Field label="Scale Slide PDF" hint="anti-crop tepi">
          <Slider
            value={Math.round((layout.slideScale ?? 1) * 100)}
            min={80}
            max={100}
            step={1}
            suffix="%"
            onChange={(pct) => patchLayout({ slideScale: pct / 100 })}
          />
        </Field>

        <Button
          variant="solid"
          size="sm"
          className="w-full"
          onClick={() => setStageEditorOpen(true)}
        >
          <Sliders size={12} /> Editor Posisi Video & Lirik (Visual)
        </Button>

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
        <Field label="Posisi">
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
        <Field label="Padding">
          <Slider value={layout.padding} min={0} max={22} suffix="%" onChange={(padding) => patchLayout({ padding })} />
        </Field>
        <Field label="Lebar teks">
          <Slider value={layout.maxWidth} min={40} max={100} suffix="%" onChange={(maxWidth) => patchLayout({ maxWidth })} />
        </Field>
        <Field label="Muat otomatis" hint="kecilkan bila panjang">
          <Toggle
            checked={layout.autoFit !== false}
            onChange={(autoFit) => patchLayout({ autoFit })}
          />
        </Field>
        {layout.autoFit === false && (
          <p className="text-[10px] leading-relaxed text-ink-400">
            Ayat yang lebih panjang dari layar akan terpotong.
          </p>
        )}
        <Field label="Referensi">
          <Segmented
            value={layout.referencePosition}
            onChange={(referencePosition) => patchLayout({ referencePosition })}
            options={[
              { value: 'top', label: 'Atas' },
              { value: 'bottom', label: 'Bawah' },
              { value: 'hidden', label: 'Sembunyi' },
            ]}
          />
        </Field>
        {layout.referencePosition !== 'hidden' && (
          <>
            <Field label="Ukuran ref" hint="relatif ke ayat">
              <Slider
                value={layout.referenceScale} min={0.2} max={0.9} step={0.02}
                onChange={(referenceScale) => patchLayout({ referenceScale })}
              />
            </Field>
            <Field label="Tampil versi">
              <Toggle checked={layout.showTranslation} onChange={(showTranslation) => patchLayout({ showTranslation })} />
            </Field>
          </>
        )}
      </Section>

      <Section title="Transisi" icon={<Sparkles size={13} />} accent="amber">
        <Field label="Efek">
          <Select
            className="flex-1 h-7"
            value={transition.kind}
            onChange={(kind) => patchTransition({ kind })}
            options={[
              { value: 'none', label: 'Tanpa efek' },
              { value: 'fade', label: 'Fade' },
              { value: 'slide-up', label: 'Slide ke atas' },
              { value: 'zoom', label: 'Zoom' },
            ]}
          />
        </Field>
        {transition.kind !== 'none' && (
          <Field label="Durasi">
            <Slider
              value={transition.duration} min={100} max={1500} step={20} suffix="ms"
              onChange={(duration) => patchTransition({ duration })}
            />
          </Field>
        )}
      </Section>

      <div className="px-4 py-5 flex items-start gap-2 text-[10px] leading-relaxed text-ink-400">
        <Palette size={12} className="shrink-0 mt-px" />
        <p>
          Semua perubahan langsung terkirim ke layar output. Simpan sebagai preset
          lewat tombol <TypeIcon size={9} className="inline" /> Simpan agar bisa
          dipakai lagi minggu depan.
        </p>
      </div>

      <StageEditorModal
        isOpen={stageEditorOpen}
        onClose={() => setStageEditorOpen(false)}
      />
    </div>
  )
}
