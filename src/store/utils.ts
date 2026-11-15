import type { Theme } from '../types/theme'

let idCounter = 0

export const nextId = () => `item-${++idCounter}`

export const setIdCounter = (count: number) => {
  idCounter = count
}

/** Deep clone suitable for the plain-data Theme shape. */
export const cloneTheme = (theme: Theme): Theme => JSON.parse(JSON.stringify(theme)) as Theme
