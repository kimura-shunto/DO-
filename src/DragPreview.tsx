import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

export function DragPreview({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return createPortal(
    <div className="drag-preview" aria-hidden="true" style={{
      left: Math.min(Math.max(x, 96), Math.max(96, window.innerWidth - 96)),
      top: y < 105 ? y + 24 : y - 62
    }}>{children}</div>,
    document.body
  )
}
