import { MatchServerApiError } from '../matchServer/api'
import { ProfileApiError } from '../profile/profileApi'
import { FollowApiError } from '../social/followApi'
import { InviteApiError } from '../social/inviteApi'

/** Domain error codes that callers should handle with inline UX. */
const EXPECTED_ERROR_CODES = new Set([
  'already_invited',
  'bad_request',
  'conflict',
  'follow_limit',
  'inbox_full',
  'invalid_cursor',
  'invite_limit',
  'invite_not_allowed',
  'match_full',
  'not_allowed',
  'not_configured',
  'not_following',
  'not_found',
  'not_joinable',
  'rate_limited',
  'timeout',
  'unauthorized',
  'ws_error',
])

const EXPECTED_HTTP_STATUSES = new Set([401, 403, 404, 409, 422, 429])

export const isNetworkError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false
  }

  if (error.name === 'AbortError') {
    return true
  }

  const message = error.message.toLowerCase()
  if (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed')
  ) {
    return true
  }

  // Browsers often surface offline fetch failures as TypeError.
  return error instanceof TypeError && (message.includes('fetch') || message.includes('network'))
}

const hasExpectedCode = (code: string | null | undefined): boolean =>
  code !== null && code !== undefined && EXPECTED_ERROR_CODES.has(code)

export const isExpectedAppError = (error: unknown): boolean => {
  if (isNetworkError(error)) {
    return true
  }

  if (error instanceof ProfileApiError) {
    return hasExpectedCode(error.code)
  }

  if (error instanceof MatchServerApiError) {
    if (hasExpectedCode(error.code)) {
      return true
    }
    return EXPECTED_HTTP_STATUSES.has(error.status)
  }

  if (error instanceof InviteApiError) {
    // Invite RPCs can fail with unmapped auth/RLS messages after a long
    // background (e.g. phone unlock). Those must stay inline, not crash.
    return true
  }

  if (error instanceof FollowApiError) {
    return hasExpectedCode(error.code)
  }

  return false
}
