import { useEffect, useState } from 'react'
import { DEFAULT_STAGE_DISPLAY_CONFIG, type ProjectionState } from '../types/projection'
import { projectionChannel } from '../services/projection'
import { mapPointerKeyToCommand } from '../services/projection/ProjectionChannel'
import { StageDisplay } from '../components/stage/StageDisplay'
import { BUILTIN_THEMES } from '../data/presets'
import { isTauri } from '../services/platform'

const INITIAL: ProjectionState = {
  mode: 'logo',
  verses: [],
  theme: BUILTIN_THEMES[0],
  stageDisplay: DEFAULT_STAGE_DISPLAY_CONFIG,
  revision: 0,
}

/**
 * Secondary Stage / Worship Leader confidence window (`#/stage`).
 * Subscribes to the same projection snapshot channel as `#/output` and
 * renders `StageDisplay`.
 */
export function StageWindow() {
  const [state, setState] = useState<ProjectionState>(INITIAL)
  const [showHint, setShowHint] = useState(!isTauri())

  useEffect(() => {
    const unsubscribe = projectionChannel.subscribe(setState)
    projectionChannel.requestSync()
    return unsubscribe
  }, [])

  useEffect(() => {
    if (!showHint) return
    const timer = setTimeout(() => setShowHint(false), 6000)
    return () => clearTimeout(timer)
  }, [showHint])

  useEffect(() => {
    document.title = 'Bible Point — Stage / WL'
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const cmd = mapPointerKeyToCommand(event)
      if (!cmd) return
      event.preventDefault()
      projectionChannel.sendControlCommand?.(cmd)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return (
    <div className="h-full w-full relative bg-black">
      <StageDisplay state={state} />

      {showHint && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 rounded-full bg-black/75 backdrop-blur px-4 py-2 text-[11px] text-white/75 pointer-events-none">
          Geser jendela Stage / WL ke monitor panggung, lalu tekan F11 untuk fullscreen
        </div>
      )}
    </div>
  )
}
