import { useCallback, useRef } from 'react'
import { shouldAcceptPadClick } from '../lib/input/shouldAcceptPadClick'

export const usePadClickGuard = () => {
  const pointerDownControlRef = useRef<string | null>(null)

  const markPointerDown = useCallback((controlId: string) => {
    pointerDownControlRef.current = controlId
  }, [])

  const acceptClick = useCallback((controlId: string, detail: number): boolean => {
    const accepted = shouldAcceptPadClick(detail, pointerDownControlRef.current === controlId)
    pointerDownControlRef.current = null
    return accepted
  }, [])

  return { markPointerDown, acceptClick }
}
