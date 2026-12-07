import { TURN_CREDENTIAL_REFRESH_MS } from './cameraSessionLimits'

export const shouldReuseIceServerCache = (
  fetchedAt: number | null,
  now: number,
  refreshAfterMs = TURN_CREDENTIAL_REFRESH_MS,
): boolean => {
  if (fetchedAt === null) {
    return false
  }
  return now - fetchedAt < refreshAfterMs
}
