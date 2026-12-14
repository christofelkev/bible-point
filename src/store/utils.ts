import type { Background, Theme } from '../types/theme'
import type { TypographyQuickOverride } from '../types/song'

let idCounter = 0

export const nextId = () => `item-${++idCounter}`

export const setIdCounter = (count: number) => {
  idCounter = count
}

/** Deep clone suitable for the plain-data Theme shape. */
export const cloneTheme = (theme: Theme): Theme => JSON.parse(JSON.stringify(theme)) as Theme

/**
 * Combines the active Theme with any live background override and per-song or
 * per-playlist-item typography & placement override. Keeping overrides separate
 * from `state.theme` ensures per-song adjustments never leak into global presets.
 */
export function resolveEffectiveTheme(
  theme: Theme,
  backgroundOverride?: Background | null,
  typographyOverride?: TypographyQuickOverride | null,
): Theme {
  let effective = theme
  if (backgroundOverride) {
    effective = { ...effective, background: backgroundOverride }
  }
  if (typographyOverride) {
    const mergedTypography = {
      ...effective.typography,
      ...(typographyOverride.fontFamily !== undefined ? { fontFamily: typographyOverride.fontFamily } : {}),
      ...(typographyOverride.size !== undefined ? { size: typographyOverride.size } : {}),
      ...(typographyOverride.uppercase !== undefined ? { uppercase: typographyOverride.uppercase } : {}),
    }
    if ('fontFamily' in typographyOverride && typographyOverride.fontSrc === undefined) {
      mergedTypography.fontSrc = undefined
      mergedTypography.fontPath = undefined
    } else if (typographyOverride.fontSrc !== undefined) {
      mergedTypography.fontSrc = typographyOverride.fontSrc
      mergedTypography.fontPath = typographyOverride.fontPath
    }

    let mergedLayout = { ...effective.layout }
    if (typographyOverride.align !== undefined) {
      mergedLayout.align = typographyOverride.align
    }
    if (typographyOverride.verticalAlign !== undefined) {
      mergedLayout.verticalAlign = typographyOverride.verticalAlign
    }

    const preset = typographyOverride.placementPreset
    if (preset === 'top') {
      mergedLayout = {
        ...mergedLayout,
        verticalAlign: 'top',
        textBox: { x: 3, y: 3, width: 94, height: 28 },
        textBoxBackground: mergedLayout.textBoxBackground ?? 'rgba(0, 0, 0, 0.58)',
        padding: Math.min(mergedLayout.padding, 4),
      }
    } else if (preset === 'bottom') {
      mergedLayout = {
        ...mergedLayout,
        verticalAlign: 'bottom',
        textBox: { x: 3, y: 71, width: 94, height: 26 },
        textBoxBackground: mergedLayout.textBoxBackground ?? 'rgba(0, 0, 0, 0.68)',
        padding: Math.min(mergedLayout.padding, 4),
      }
    } else if (preset === 'middle') {
      mergedLayout = {
        ...mergedLayout,
        verticalAlign: 'middle',
        textBox: undefined,
        textBoxBackground: undefined,
      }
    }

    effective = { ...effective, typography: mergedTypography, layout: mergedLayout }
  }
  return effective
}
