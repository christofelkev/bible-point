import type { Theme } from './theme'
import type { Verse } from './bible'

/**
 * Workspace mode:
 * - `bible` - Scripture reading, omnibox search, and verse selection.
 * - `live`  - Worship song presentation, slide matrix, and service setlist.
 */
export type AppWorkspaceMode = 'bible' | 'live'

/**
 * What the output window is currently showing.
 *
 * - `live`   – verses or slides are on screen
 * - `clear`  – background only, text hidden (for worship / transitions)
 * - `black`  – full black, used to cut away instantly
 * - `logo`   – idle screen shown before the service starts
 */
export type ProjectionMode = 'live' | 'clear' | 'black' | 'logo'

export type SlideKind = 'bible' | 'song' | 'presentation' | 'custom'

/** Universal presentation slide payload (used for songs, lyrics, presentations, and custom slides). */
export interface ProjectionSlide {
  kind: SlideKind
  lines: string[]
  /** Section label e.g. "Verse 1", "Chorus", "Bridge", "Slide 1" */
  badge?: string
  /** Whether this slide marks the start of a section/group */
  isSectionStart?: boolean
  /** Reference or metadata e.g. "Goodness of God — Bethel Music" or presentation file name */
  reference?: string
  /** Secondary label e.g. "TB", "CCLI #123456", "PDF" */
  secondaryMeta?: string
  /** Current slide progress indicator e.g. "1 / 3" */
  slideProgress?: string
  /** Optional URL of a rendered slide image (Tauri asset:// or web blob:) */
  imageUrl?: string
  /** Stable on-disk path to the slide image */
  imagePath?: string
}

/** Configuration for the secondary Stage / Worship Leader confidence monitor (`#/stage`). */
export interface StageDisplayConfig {
  mode: 'confidence' | 'mirror-clean'
  showClock: boolean
  showNextSlide: boolean
  /** Font scale multiplier on the Stage/WL screen (0.7..1.6, default 1.0). */
  fontSizeScale: number
}

export const DEFAULT_STAGE_DISPLAY_CONFIG: StageDisplayConfig = {
  mode: 'confidence',
  showClock: true,
  showNextSlide: true,
  fontSizeScale: 1.0,
}

export type CountdownPosition =
  | 'fullscreen'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'bottom-center'

export type CountdownFormat = 'auto' | 'mm:ss' | 'hh:mm:ss'
export type CountdownExpireAction = 'hold' | 'overtime' | 'message' | 'hide'

/** Persistent visual & timing preferences for the countdown timer. */
export interface CountdownConfig {
  mode: 'duration' | 'target-time'
  /** Default duration in seconds (used when mode === 'duration'). */
  durationSeconds: number
  /** Target wall-clock time "HH:MM" (used when mode === 'target-time'). */
  targetTime: string
  format: CountdownFormat
  position: CountdownPosition
  /** Digit font size in container query height units (`cqh`). */
  size: number
  label: string
  color: string
  warningColor: string
  showBackdrop: boolean
  onExpire: CountdownExpireAction
  expireMessage: string
  showOnAudience: boolean
  showOnStage: boolean
}

export const DEFAULT_COUNTDOWN_CONFIG: CountdownConfig = {
  mode: 'duration',
  durationSeconds: 300,
  targetTime: '09:00',
  format: 'auto',
  position: 'fullscreen',
  size: 18,
  label: 'Ibadah Segera Dimulai',
  color: '#ffffff',
  warningColor: '#f87171',
  showBackdrop: true,
  onExpire: 'overtime',
  expireMessage: 'Ibadah Dimulai',
  showOnAudience: true,
  showOnStage: true,
}

/**
 * Ephemeral runtime state broadcast inside `ProjectionState`.
 *
 * Uses an absolute `targetEpochMs` while running so every window ticks locally
 * in sync without sending IPC snapshots every second.
 */
export interface CountdownSnapshot {
  status: 'idle' | 'running' | 'paused'
  targetEpochMs: number | null
  remainingMs: number
  config: CountdownConfig
}

/** The complete snapshot the output and stage windows need in order to render. */
export interface ProjectionState {
  mode: ProjectionMode
  verses: Verse[]
  slide?: ProjectionSlide | null
  /** Next lyric/presentation slide shown on the WL Stage Confidence Monitor. */
  nextSlide?: ProjectionSlide | null
  /** Next verse preview text when projecting Scripture. */
  nextLabel?: string
  theme: Theme
  stageDisplay?: StageDisplayConfig
  countdown?: CountdownSnapshot | null
  /** Increments on every push so the stage can retrigger its transition. */
  revision: number
}
