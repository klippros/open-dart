import { useEffect, useRef } from 'react'
import { shouldAcceptPadClick } from '../lib/input/shouldAcceptPadClick'

/**
 * Require a pointer down on this control before accepting a scoring click.
 * Keyboard and assistive activations still use `detail === 0`.
 */
export const usePadClickGuard = () => {
  const pointerDownRef = useRef(false)
  const disarmTimeoutRef = useRef<number | null>(null)

  const clearDisarmTimeout = () => {
    if (disarmTimeoutRef.current === null) {
      return
    }

    window.clearTimeout(disarmTimeoutRef.current)
    disarmTimeoutRef.current = null
  }

  const disarm = () => {
    clearDisarmTimeout()
    pointerDownRef.current = false
  }

  const finishPointer = () => {
    clearDisarmTimeout()
    // Click fires in the same turn as pointer up. If a swipe or cancelled
    // gesture never produces a click, drop the armed flag before the next visit.
    disarmTimeoutRef.current = window.setTimeout(() => {
      disarmTimeoutRef.current = null
      pointerDownRef.current = false
    }, 0)
  }

  useEffect(() => {
    const handlePointerEnd = () => {
      if (!pointerDownRef.current) {
        return
      }

      finishPointer()
    }

    window.addEventListener('pointerup', handlePointerEnd)
    window.addEventListener('pointercancel', handlePointerEnd)

    return () => {
      window.removeEventListener('pointerup', handlePointerEnd)
      window.removeEventListener('pointercancel', handlePointerEnd)
      clearDisarmTimeout()
    }
  }, [])

  return {
    markPointerDown: (button: number) => {
      if (button !== 0) {
        return
      }

      clearDisarmTimeout()
      pointerDownRef.current = true
    },
    cancelPointer: disarm,
    finishPointer,
    acceptClick: (detail: number) => {
      const accepted = shouldAcceptPadClick(detail, pointerDownRef.current)
      disarm()
      return accepted
    },
  }
}
