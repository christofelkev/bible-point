import type { Background, Theme } from '../types/theme'
import type { PlaylistTypographyOverride } from './types'

let idCounter = 0

export const nextId = () => `item-${++idCounter}`

export const setIdCounter = (count: number) => {
  idCounter = count
}

/** Deep clone suitable for the plain-data Theme shape. */
export const cloneTheme = (theme: Theme): Theme => JSON.parse(JSON.stringify(theme)) as Theme

/**
 * Combines the active Theme with any live background override and per-playlist-item
 * typography override. Keeping overrides separate from `state.theme` ensures
 * per-song font adjustments never leak into other playlist items or global presets.
 */
export function resolveEffectiveTheme(
  theme: Theme,
  backgroundOverride?: Background | null,
  typographyOverride?: PlaylistTypographyOverride | null,
): Theme {
  let effective = theme
  if (backgroundOverride) {
    effective = { ...effective, background: backgroundOverride }
  }
  if (typographyOverride) {
    const mergedTypography = { ...effective.typography, ...typographyOverride }
    if ('fontFamily' in typographyOverride && !('fontSrc' in typographyOverride)) {
      mergedTypography.fontSrc = undefined
      mergedTypography.fontPath = undefined
    }
    effective = { ...effective, typography: mergedTypography }
  }
  return effective
}
