import { useCallback, useState } from 'react'
import { isExpectedAppError } from '../lib/errors/isExpectedAppError'
import { toError } from '../lib/errors/toError'

/**
 * Schedules an unexpected error to be thrown during render so a React error
 * boundary can show the support fallback. Expected network/domain errors are
 * left for the caller to handle inline.
 */
export const useUnexpectedError = (): {
  throwUnexpected: (error: unknown) => void
  /** Returns true when the error is expected and should stay inline. */
  handleCaughtError: (error: unknown) => boolean
} => {
  const [fatalError, setFatalError] = useState<Error | null>(null)

  if (fatalError !== null) {
    throw fatalError
  }

  const throwUnexpected = useCallback((error: unknown) => {
    setFatalError(toError(error))
  }, [])

  const handleCaughtError = useCallback(
    (error: unknown): boolean => {
      if (isExpectedAppError(error)) {
        return true
      }
      throwUnexpected(error)
      return false
    },
    [throwUnexpected],
  )

  return { throwUnexpected, handleCaughtError }
}
