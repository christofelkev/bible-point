import type { StateCreator } from 'zustand'
import type { AppState, LayoutSlice, PanelCollapsed, PanelSizes } from '../types'
import {
  DEFAULT_PANEL_COLLAPSED,
  DEFAULT_PANEL_SIZES,
  MIN_CENTER_WIDTH,
  PANEL_CONSTRAINTS,
} from '../types'
import { clampUiZoom, setAppFullscreen, setAppUiZoom } from '../../services/platform'

type PanelKey = 'left' | 'right' | 'bottom'

const RAIL_WIDTH = 24
const DRAG_IDLE_RESET_MS = 400

function getViewportWidth(): number {
  if (typeof window !== 'undefined' && window.innerWidth > 0) {
    return window.innerWidth
  }
  return 1280
}

/**
 * Clamps open side panel widths so `left + right + MIN_CENTER_WIDTH <= viewportWidth`
 * (or accounts for the slim rail when one side is collapsed), preventing RightPanel
 * from clipping off laptop screens.
 */
function clampSideSizesToViewport(
  sizes: PanelSizes,
  collapsed: PanelCollapsed,
  viewportWidth: number,
): PanelSizes {
  if (viewportWidth <= 0) return sizes

  const leftC = PANEL_CONSTRAINTS.left
  const rightC = PANEL_CONSTRAINTS.right

  let left = Math.max(leftC.min, Math.min(leftC.max, sizes.left))
  let right = Math.max(rightC.min, Math.min(rightC.max, sizes.right))

  if (!collapsed.left && !collapsed.right) {
    const maxCombined = Math.max(0, viewportWidth - MIN_CENTER_WIDTH)
    if (left + right > maxCombined) {
      const excess = left + right - maxCombined
      const leftSlack = Math.max(0, left - leftC.min)
      const rightSlack = Math.max(0, right - rightC.min)
      const totalSlack = leftSlack + rightSlack

      if (totalSlack >= excess && totalSlack > 0) {
        const leftDrop = Math.round((excess * leftSlack) / totalSlack)
        const rightDrop = excess - leftDrop
        left = Math.max(leftC.min, left - leftDrop)
        right = Math.max(rightC.min, right - rightDrop)
        if (left + right > maxCombined) {
          const rem = left + right - maxCombined
          if (right - rem >= rightC.min) right -= rem
          else left = Math.max(leftC.min, left - rem)
        }
      } else {
        const totalMin = leftC.min + rightC.min
        left = Math.max(80, Math.floor((maxCombined * leftC.min) / totalMin))
        right = Math.max(80, maxCombined - left)
      }
    }
  } else if (!collapsed.left) {
    const maxLeft = Math.max(0, viewportWidth - MIN_CENTER_WIDTH - RAIL_WIDTH)
    left = Math.min(left, Math.max(80, maxLeft))
  } else if (!collapsed.right) {
    const maxRight = Math.max(0, viewportWidth - MIN_CENTER_WIDTH - RAIL_WIDTH)
    right = Math.min(right, Math.max(80, maxRight))
  }

  return { ...sizes, left, right }
}

export const createLayoutSlice: StateCreator<AppState, [], [], LayoutSlice> = (set, get) => {
  // Tracks inward drag past `min` toward `collapseThreshold` without visually squishing panels below `min`.
  const dragState: Record<PanelKey, { virtual: number | null; lastAt: number }> = {
    left: { virtual: null, lastAt: 0 },
    right: { virtual: null, lastAt: 0 },
    bottom: { virtual: null, lastAt: 0 },
  }

  return {
    workspaceMode: 'bible',
    presentationSubTab: 'songs',
    panelTab: 'design',
    panelSizes: { ...DEFAULT_PANEL_SIZES },
    panelCollapsed: { ...DEFAULT_PANEL_COLLAPSED },
    uiZoom: 1,
    startFullscreen: true,
    showSafeArea: true,

    setWorkspaceMode(mode) {
      set({ workspaceMode: mode })
    },

    setPresentationSubTab(tab) {
      set({ presentationSubTab: tab })
    },

    setPanelTab(tab) {
      set({ panelTab: tab })
    },

    setPanelSize(panel, size) {
      dragState[panel].virtual = null
      const { min, max } = PANEL_CONSTRAINTS[panel]
      const clamped = Math.max(min, Math.min(max, size))
      set((s) => {
        const candidate = { ...s.panelSizes, [panel]: clamped }
        if (panel === 'bottom') return { panelSizes: candidate }
        return {
          panelSizes: clampSideSizesToViewport(candidate, s.panelCollapsed, getViewportWidth()),
        }
      })
    },

    adjustPanelSize(panel, delta) {
      const now = Date.now()
      if (dragState[panel].lastAt > 0 && now - dragState[panel].lastAt > DRAG_IDLE_RESET_MS) {
        dragState[panel].virtual = null
      }
      dragState[panel].lastAt = now

      const { panelSizes, panelCollapsed } = get()
      const constraints = PANEL_CONSTRAINTS[panel]

      if (panelCollapsed[panel]) {
        if (delta <= 0) return
        dragState[panel].virtual = null
        const nextCollapsed = { ...panelCollapsed, [panel]: false }
        const restored = Math.max(constraints.min, Math.min(constraints.max, panelSizes[panel]))
        const candidate = { ...panelSizes, [panel]: restored }
        const nextSizes =
          panel === 'bottom'
            ? candidate
            : clampSideSizesToViewport(candidate, nextCollapsed, getViewportWidth())
        set({ panelCollapsed: nextCollapsed, panelSizes: nextSizes })
        return
      }

      const base = dragState[panel].virtual ?? panelSizes[panel]
      const rawNext = base + delta

      if (rawNext < constraints.collapseThreshold) {
        dragState[panel].virtual = null
        set((s) => ({
          panelCollapsed: { ...s.panelCollapsed, [panel]: true },
        }))
        return
      }

      if (rawNext < constraints.min) {
        dragState[panel].virtual = rawNext
        if (panelSizes[panel] !== constraints.min) {
          set((s) => ({
            panelSizes: { ...s.panelSizes, [panel]: constraints.min },
          }))
        }
        return
      }

      dragState[panel].virtual = null
      const desired = Math.min(constraints.max, rawNext)

      if (panel === 'bottom') {
        set((s) => ({ panelSizes: { ...s.panelSizes, bottom: desired } }))
        return
      }

      const viewportWidth = getViewportWidth()
      const other: 'left' | 'right' = panel === 'left' ? 'right' : 'left'
      const otherC = PANEL_CONSTRAINTS[other]

      if (panelCollapsed[other]) {
        const maxAllowed = Math.max(constraints.min, viewportWidth - MIN_CENTER_WIDTH - RAIL_WIDTH)
        const nextSize = Math.min(desired, maxAllowed)
        set((s) => ({ panelSizes: { ...s.panelSizes, [panel]: nextSize } }))
        return
      }

      const maxCombined = Math.max(0, viewportWidth - MIN_CENTER_WIDTH)
      const otherSize = panelSizes[other]

      if (desired + otherSize <= maxCombined) {
        set((s) => ({ panelSizes: { ...s.panelSizes, [panel]: desired } }))
      } else {
        const availableForOther = maxCombined - desired
        if (availableForOther >= otherC.min) {
          set((s) => ({
            panelSizes: { ...s.panelSizes, [panel]: desired, [other]: availableForOther },
          }))
        } else {
          const nextOther = Math.min(otherSize, Math.max(80, maxCombined - constraints.min))
          const maxForPanel = Math.max(80, maxCombined - nextOther)
          const nextPanel = Math.min(desired, maxForPanel)
          set((s) => ({
            panelSizes: { ...s.panelSizes, [panel]: nextPanel, [other]: nextOther },
          }))
        }
      }
    },

    resetPanelSize(panel) {
      dragState[panel].virtual = null
      set((s) => {
        const candidate = { ...s.panelSizes, [panel]: DEFAULT_PANEL_SIZES[panel] }
        if (panel === 'bottom') return { panelSizes: candidate }
        return {
          panelSizes: clampSideSizesToViewport(candidate, s.panelCollapsed, getViewportWidth()),
        }
      })
    },

    resetAllPanels() {
      dragState.left.virtual = null
      dragState.right.virtual = null
      dragState.bottom.virtual = null
      const collapsed = { ...DEFAULT_PANEL_COLLAPSED }
      set({
        panelCollapsed: collapsed,
        panelSizes: clampSideSizesToViewport({ ...DEFAULT_PANEL_SIZES }, collapsed, getViewportWidth()),
      })
    },

    togglePanelCollapse(panel) {
      get().setPanelCollapsed(panel, !get().panelCollapsed[panel])
    },

    setPanelCollapsed(panel, collapsed) {
      dragState[panel].virtual = null
      set((s) => {
        const nextCollapsed = { ...s.panelCollapsed, [panel]: collapsed }
        if (!collapsed && (panel === 'left' || panel === 'right')) {
          const clamped = clampSideSizesToViewport(s.panelSizes, nextCollapsed, getViewportWidth())
          return { panelCollapsed: nextCollapsed, panelSizes: clamped }
        }
        return { panelCollapsed: nextCollapsed }
      })
    },

    clampPanelsToViewport(viewportWidth) {
      const { panelSizes, panelCollapsed } = get()
      const next = clampSideSizesToViewport(panelSizes, panelCollapsed, viewportWidth)
      if (next.left !== panelSizes.left || next.right !== panelSizes.right) {
        set({ panelSizes: next })
      }
    },

    setUiZoom(zoom) {
      const next = clampUiZoom(zoom)
      set({ uiZoom: next })
      void setAppUiZoom(next)
    },

    adjustUiZoom(delta) {
      get().setUiZoom(get().uiZoom + delta)
    },

    setStartFullscreen(enabled) {
      set({ startFullscreen: enabled })
      void setAppFullscreen(enabled)
    },

    setShowSafeArea(visible) {
      set({ showSafeArea: visible })
    },
  }
}
