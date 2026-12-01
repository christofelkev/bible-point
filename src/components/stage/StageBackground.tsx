import { useEffect, useRef, useState } from 'react'
import type { Background, Overlay, StageLayout } from '../../types/theme'
import { openCameraStream } from '../../services/camera'

/**
 * Turns a Background into the CSS `background` shorthand it represents.
 *
 * Video and camera streams are not expressible in CSS, so they return black —
 * callers that can show a video render one on top, and callers that only need a
 * swatch (the preset grid) get a sensible stand-in.
 */
export function backgroundCss(background: Background): string {
  switch (background.kind) {
    case 'solid':
      return background.color
    case 'gradient': {
      const stops = background.stops.map((s) => `${s.color} ${s.at}%`).join(', ')
      return background.shape === 'radial'
        ? `radial-gradient(circle at 50% 45%, ${stops})`
        : `linear-gradient(${background.angle}deg, ${stops})`
    }
    case 'image':
      return `#000 url("${background.src}") center / ${background.fit} no-repeat`
    case 'video':
    case 'camera':
      return '#000'
  }
}

interface Props {
  background: Background
  overlay: Overlay
  layout?: StageLayout
  /** True when mounted in the operator's preview; allows `outputOnly` cameras to yield to the projector. */
  isPreview?: boolean
}

/**
 * The backdrop layer of the stage.
 *
 * Supports positioned `mediaBox` regions, zoom/pan transforms (`mediaScale`,
 * `mediaOffsetX/Y`), looping video files, and live DSLR/capture-card camera input.
 * Blur is applied to this layer only — never to the text.
 */
export function StageBackground({ background, overlay, layout, isPreview = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const cameraVideoRef = useRef<HTMLVideoElement>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)

  const inset = overlay.blur > 0 ? `-${overlay.blur * 2}px` : 0
  const filter = overlay.blur > 0 ? `blur(${overlay.blur}px)` : undefined

  const isVideo = background.kind === 'video'
  const isPaused = isVideo ? background.paused : undefined
  const seekTime = isVideo ? background.seekTime : undefined
  const isLoop = isVideo ? (background.loop ?? true) : true

  const isCamera = background.kind === 'camera'
  const cameraDeviceId = isCamera ? background.deviceId : ''
  const cameraLabel = isCamera ? background.label : undefined
  const cameraSuppressed = isCamera && Boolean(background.outputOnly && isPreview)

  const mediaBox = layout?.mediaBox
  const mediaScale = layout?.mediaScale ?? 1
  const mediaOffsetX = layout?.mediaOffsetX ?? 0
  const mediaOffsetY = layout?.mediaOffsetY ?? 0
  const mirrorX = isCamera && background.mirror ? -1 : 1

  const hasTransform =
    mediaScale !== 1 || mediaOffsetX !== 0 || mediaOffsetY !== 0 || mirrorX !== 1
  const mediaTransform = hasTransform
    ? `translate(${mediaOffsetX}%, ${mediaOffsetY}%) scale(${mediaScale * mirrorX}, ${mediaScale})`
    : undefined

  const boxStyle: React.CSSProperties = mediaBox
    ? {
        left: `${mediaBox.x}%`,
        top: `${mediaBox.y}%`,
        width: `${mediaBox.width}%`,
        height: `${mediaBox.height}%`,
      }
    : { inset: 0 }

  useEffect(() => {
    const video = videoRef.current
    if (!video || !isVideo) return

    if (isPaused) {
      video.pause()
    } else {
      void video.play().catch(() => {})
    }
  }, [isVideo, isPaused])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !isVideo) return

    if (typeof seekTime === 'number' && Math.abs(video.currentTime - seekTime) > 0.4) {
      video.currentTime = seekTime
    }
  }, [isVideo, seekTime])

  useEffect(() => {
    if (!isCamera || cameraSuppressed) return

    let cancelled = false
    let activeStream: MediaStream | null = null
    const videoEl = cameraVideoRef.current

    void openCameraStream(cameraDeviceId, cameraLabel)
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        activeStream = stream
        setCameraError(null)
        if (videoEl) {
          videoEl.srcObject = stream
          void videoEl.play().catch(() => {})
        }
      })
      .catch((err) => {
        if (cancelled) return
        const msg =
          err instanceof DOMException && err.name === 'NotReadableError'
            ? 'Kamera sedang dipakai jendela/aplikasi lain'
            : err instanceof DOMException && err.name === 'NotAllowedError'
              ? 'Izin akses kamera ditolak oleh sistem'
              : 'Kamera / Capture Card tidak terdeteksi'
        setCameraError(msg)
      })

    return () => {
      cancelled = true
      if (videoEl) {
        videoEl.srcObject = null
      }
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop())
      }
    }
  }, [isCamera, cameraSuppressed, cameraDeviceId, cameraLabel])

  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundColor: layout?.backdropColor ?? '#000000' }}
      />

      <div className="absolute overflow-hidden pointer-events-none" style={boxStyle}>
        {isCamera ? (
          cameraSuppressed ? (
            <div className="absolute inset-0 bg-ink-950/90 flex items-center justify-center text-white/70 text-[2.4cqh] text-center px-[4cqw]">
              Kamera Aktif di Proyektor ({cameraLabel || 'DSLR / Capture'})
            </div>
          ) : cameraError ? (
            <div className="absolute inset-0 bg-ink-950 flex items-center justify-center text-rose-300/85 text-[2.3cqh] text-center px-[4cqw]">
              {cameraError}
            </div>
          ) : (
            <video
              ref={cameraVideoRef}
              className="absolute pointer-events-none"
              style={{
                inset,
                width: `calc(100% + ${overlay.blur * 4}px)`,
                height: `calc(100% + ${overlay.blur * 4}px)`,
                objectFit: background.fit,
                filter,
                transform: mediaTransform,
              }}
              autoPlay
              muted
              playsInline
            />
          )
        ) : isVideo ? (
          <video
            ref={videoRef}
            key={background.src}
            className="absolute pointer-events-none"
            style={{
              inset,
              width: `calc(100% + ${overlay.blur * 4}px)`,
              height: `calc(100% + ${overlay.blur * 4}px)`,
              objectFit: background.fit,
              filter,
              transform: mediaTransform,
            }}
            src={background.src}
            autoPlay
            loop={isLoop}
            muted
            playsInline
          />
        ) : (
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              inset,
              background: backgroundCss(background),
              filter,
              transform: mediaTransform,
            }}
          />
        )}

        {overlay.dim > 0 && (
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{ background: `rgba(0,0,0,${overlay.dim})` }}
          />
        )}
      </div>
    </>
  )
}
