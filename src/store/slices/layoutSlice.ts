import type { StateCreator } from 'zustand'
import type { AppState, LayoutSlice } from '../types'
import { DEFAULT_PANEL_SIZES, PANEL_CONSTRAINTS } from '../types'

export const createLayoutSlice: StateCreator<AppState, [], [], LayoutSlice> = (set, get) => ({
  workspaceMode: 'bible',
  presentationSubTab: 'songs',
  panelTab: 'design',
  panelSizes: { ...DEFAULT_PANEL_SIZES },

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
    const { min, max } = PANEL_CONSTRAINTS[panel]
    const clamped = Math.max(min, Math.min(max, size))
    set((s) => ({ panelSizes: { ...s.panelSizes, [panel]: clamped } }))
  },

  adjustPanelSize(panel, delta) {
    const current = get().panelSizes[panel]
    const { min, max } = PANEL_CONSTRAINTS[panel]
    const clamped = Math.max(min, Math.min(max, current + delta))
    set((s) => ({ panelSizes: { ...s.panelSizes, [panel]: clamped } }))
  },

  resetPanelSize(panel) {
    set((s) => ({ panelSizes: { ...s.panelSizes, [panel]: DEFAULT_PANEL_SIZES[panel] } }))
  },
})
