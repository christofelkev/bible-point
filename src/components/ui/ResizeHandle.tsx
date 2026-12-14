import { useState, useCallback, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip'

interface Props {
  /** 'col' for vertical divider (horizontal resize), 'row' for horizontal divider (vertical resize) */
  direction: 'col' | 'row'
  /** Incremental pixel delta on each move */
  onDrag: (delta: number) => void
  /** Called when drag ends, useful for saving state or committing debounces */
  onDragEnd?: () => void
  /** Called when user double clicks the divider, e.g. to reset to default */
  onDoubleClick?: () => void
  /** Whether the associated side panel is collapsed into a slim rail */
  collapsed?: boolean
  /** Toggles collapsed state of the associated panel */
  onToggleCollapse?: () => void
  /** Which side of the center workspace the collapsible panel sits on */
  collapseSide?: 'left' | 'right'
  className?: string
  title?: string
}

export function ResizeHandle({
  direction,
  onDrag,
  onDragEnd,
  onDoubleClick,
  collapsed = false,
  onToggleCollapse,
  collapseSide = 'left',
  className,
  title = 'Tarik untuk mengubah ukuran (klik ganda untuk reset)',
}: Props) {
  const [isDragging, setIsDragging] = useState(false)
  const lastPosRef = useRef(0)

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Only respond to main button (left click)
      if (e.button !== 0) return

      e.preventDefault()
      setIsDragging(true)

      const isCol = direction === 'col'
      lastPosRef.current = isCol ? e.clientX : e.clientY

      const prevCursor = document.body.style.cursor
      const prevUserSelect = document.body.style.userSelect
      document.body.style.cursor = isCol ? 'col-resize' : 'row-resize'
      document.body.style.userSelect = 'none'

      const handlePointerMove = (ev: PointerEvent) => {
        const currentPos = isCol ? ev.clientX : ev.clientY
        const delta = currentPos - lastPosRef.current
        if (delta !== 0) {
          lastPosRef.current = currentPos
          onDrag(delta)
        }
      }

      const handlePointerUp = () => {
        setIsDragging(false)
        document.body.style.cursor = prevCursor
        document.body.style.userSelect = prevUserSelect
        window.removeEventListener('pointermove', handlePointerMove)
        window.removeEventListener('pointerup', handlePointerUp)
        onDragEnd?.()
      }

      window.addEventListener('pointermove', handlePointerMove)
      window.addEventListener('pointerup', handlePointerUp)
    },
    [direction, onDrag, onDragEnd],
  )

  const isCol = direction === 'col'
  const isLeftSide = collapseSide === 'left'

  if (isCol && collapsed && onToggleCollapse) {
    const ExpandIcon = isLeftSide ? ChevronRight : ChevronLeft
    const expandLabel = isLeftSide
      ? 'Tampilkan panel kiri (Ctrl+B)'
      : 'Tampilkan panel kontrol (Ctrl+Alt+B)'

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={expandLabel}
            className={cn(
              'group w-6 shrink-0 h-full flex flex-col items-center justify-between py-2.5 select-none cursor-pointer transition-colors z-20',
              'bg-ink-900/90 hover:bg-ink-850 text-ink-400 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70',
              isLeftSide ? 'border-r border-ink-800' : 'border-l border-ink-800',
              className,
            )}
          >
            <span className="h-6 w-5 rounded flex items-center justify-center text-ink-300 bg-ink-850 border border-ink-700/80 group-hover:border-amber-400/60 group-hover:text-amber-300 transition-colors">
              <ExpandIcon size={13} />
            </span>

            <span className="w-0.5 h-8 rounded-full bg-ink-700/80 group-hover:bg-amber-400/70 transition-colors" />
            <span className="h-6" />
          </button>
        </TooltipTrigger>
        <TooltipContent side={isLeftSide ? 'right' : 'left'}>{expandLabel}</TooltipContent>
      </Tooltip>
    )
  }

  const CollapseIcon = isLeftSide ? ChevronLeft : ChevronRight
  const collapseLabel = isLeftSide
    ? 'Sembunyikan panel kiri (Ctrl+B)'
    : 'Sembunyikan panel kontrol (Ctrl+Alt+B)'

  return (
    <div
      onPointerDown={handlePointerDown}
      onDoubleClick={onDoubleClick}
      title={title}
      className={cn(
        'group relative shrink-0 select-none transition-colors z-20',
        isCol
          ? 'w-1.5 cursor-col-resize -mx-0.5 flex justify-center'
          : 'h-1.5 cursor-row-resize -my-0.5 flex items-center',
        className,
      )}
    >
      {/* Expanded invisible hit area for effortless targeting */}
      <div
        className={cn(
          'absolute z-10',
          isCol
            ? 'inset-y-0 -left-1 -right-1 cursor-col-resize'
            : 'inset-x-0 -top-1 -bottom-1 cursor-row-resize',
        )}
      />

      {/* Visual divider line */}
      <div
        className={cn(
          'transition-all duration-150',
          isCol ? 'w-px h-full' : 'h-px w-full',
          isDragging
            ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
            : 'bg-ink-800 group-hover:bg-amber-400/80 group-hover:shadow-[0_0_4px_rgba(251,191,36,0.4)]',
        )}
      />

      {/* Hover chevron button to collapse side panel */}
      {isCol && onToggleCollapse && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onToggleCollapse()
              }}
              aria-label={collapseLabel}
              className={cn(
                'absolute top-1/2 -translate-y-1/2 z-30 h-7 w-4 rounded-sm border border-ink-700 bg-ink-900/95 text-ink-300 shadow-md',
                'flex items-center justify-center cursor-pointer transition-all',
                'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
                'hover:bg-ink-800 hover:text-amber-300 hover:border-amber-400/60',
                isDragging && 'opacity-0 pointer-events-none',
              )}
            >
              <CollapseIcon size={11} />
            </button>
          </TooltipTrigger>
          <TooltipContent side={isLeftSide ? 'right' : 'left'}>{collapseLabel}</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
