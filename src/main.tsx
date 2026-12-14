import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// Prevent default WebView2 / browser context menu globally across the app
window.addEventListener('contextmenu', (e) => {
  e.preventDefault()
})

/**
 * Both windows load the same bundle; the hash decides which one renders.
 *
 * Keeping it to a hash check avoids a router dependency for what is, and will
 * stay, a two-screen app.
 *
 * Dynamic lazy loading isolates OutputWindow into its own tiny chunk so the
 * secondary projector window never loads heavy operator code (PDF parser,
 * song editor, media bin, etc.).
 */
const isOutput = window.location.hash.startsWith('#/output')
const isStage = window.location.hash.startsWith('#/stage')

const ControlWindow = lazy(() =>
  import('./routes/ControlWindow').then((m) => ({ default: m.ControlWindow })),
)
const OutputWindow = lazy(() =>
  import('./routes/OutputWindow').then((m) => ({ default: m.OutputWindow })),
)
const StageWindow = lazy(() =>
  import('./routes/StageWindow').then((m) => ({ default: m.StageWindow })),
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<div className="bg-ink-950 w-screen h-screen" />}>
      {isOutput ? <OutputWindow /> : isStage ? <StageWindow /> : <ControlWindow />}
    </Suspense>
  </StrictMode>,
)
