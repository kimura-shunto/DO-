import { useRef, type TouchEvent } from 'react'

export function useSwipe(onSlide: (direction: number) => void) {
  const start = useRef<{ x: number; y: number } | undefined>(undefined)
  return {
    onTouchStart(event: TouchEvent) {
      const touch = event.touches[0]
      start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : undefined
    },
    onTouchCancel() { start.current = undefined },
    onTouchEnd(event: TouchEvent) {
      const origin = start.current
      start.current = undefined
      if (!origin) return
      const touch = event.changedTouches[0]
      const dx = touch.clientX - origin.x
      const dy = touch.clientY - origin.y
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.3) onSlide(dx < 0 ? 1 : -1)
    }
  }
}
