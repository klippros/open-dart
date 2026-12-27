import { useEffect, useRef } from 'react'
import { shouldAcceptPadClick } from '../lib/input/shouldAcceptPadClick'

/**
 * Require a pointer down on this control before accepting a scoring click.
 * Keyboard and assistive activations still use `detail === 0`.
 */
export const usePadClickGuard = () => {
  const pointerDownRef = useRef(false)

  const disarm = () => {
    pointerDownRef.current = false
  }

  const finishPointer = () => {
    // Touch clicks arrive in a later task after pointer up. Stay armed until
    // that click, a cancel, or the next pointer down.
  }

  useEffect(() => {
    const handlePointerDown = () => {
      // A later leftover click must not ride an earlier gesture that never
      // produced a click. Capture runs before the control's pointer down, so
      // the matching tap can still re-arm afterwards.
      if (pointerDownRef.current) {
        disarm()
      }
    }

    const handlePointerCancel = () => {
      disarm()
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('pointercancel', handlePointerCancel)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('pointercancel', handlePointerCancel)
    }
  }, [])

  return {
    markPointerDown: (button: number) => {
      if (button !== 0) {
        return
      }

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
