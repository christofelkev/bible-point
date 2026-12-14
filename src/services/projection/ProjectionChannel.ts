import type { ProjectionState } from '../../types/projection'

export type ProjectionControlCommand = 'next' | 'prev' | 'black' | 'clear'

/** Maps presenter pointer / keyboard shortcuts in output windows to control commands. */
export function mapPointerKeyToCommand(event: KeyboardEvent): ProjectionControlCommand | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  if (
    event.key === 'PageDown' ||
    event.key === 'ArrowRight' ||
    event.key === 'ArrowDown' ||
    event.key === ' '
  ) {
    return 'next'
  }
  if (event.key === 'PageUp' || event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    return 'prev'
  }
  if (event.key === '.' || event.key === 'b' || event.key === 'B') {
    return 'black'
  }
  if (event.key === 'c' || event.key === 'C') {
    return 'clear'
  }
  return null
}

/**
 * One-way link from the control window to the output window.
 *
 * The control window owns the state and pushes complete snapshots; the output
 * window only listens. Sending whole snapshots rather than diffs keeps the
 * output window stateless, so it renders correctly even if it opens late or is
 * closed and reopened mid-service.
 */
export interface ProjectionChannel {
  /** Push the current snapshot to every listening output window. */
  publish(state: ProjectionState): void

  /**
   * Listen for snapshots. Returns an unsubscribe function.
   * Called by the output window on mount.
   */
  subscribe(handler: (state: ProjectionState) => void): () => void

  /**
   * Ask the control window to republish. The output window calls this on mount
   * so it does not sit blank until the operator's next action.
   */
  requestSync(): void

  /** Register the responder for `requestSync`. Called by the control window. */
  onSyncRequest(handler: () => void): () => void

  /** Forward pointer/navigation commands from output/stage windows back to ControlWindow. */
  sendControlCommand?: (cmd: ProjectionControlCommand) => void

  /** Listen for pointer/navigation commands sent from output/stage windows. */
  onControlCommand?: (handler: (cmd: ProjectionControlCommand) => void) => () => void

  /** Release the underlying transport. */
  close(): void
}
