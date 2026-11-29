import { MatchServerApiError } from '../matchServer/api'
import { ProfileApiError } from '../profile/profileApi'
import { FollowApiError } from '../social/followApi'
import { InviteApiError } from '../social/inviteApi'
import { isNetworkError } from './isExpectedAppError'

export const getExpectedErrorMessage = (error: unknown, fallback: string): string => {
  if (isNetworkError(error)) {
    return 'Could not reach the server. Check your connection and try again.'
  }

  if (
    error instanceof ProfileApiError ||
    error instanceof MatchServerApiError ||
    error instanceof FollowApiError ||
    error instanceof InviteApiError
  ) {
    return error.message
  }

  return fallback
}

export const getExpectedProfileLoadMessage = (error: unknown): string => {
  if (error instanceof ProfileApiError) {
    switch (error.code) {
      case 'unauthorized':
        return 'Sign in to view player profiles.'
      case 'not_found':
        return 'That player profile could not be found.'
      case 'rate_limited':
        return 'Too many profile requests. Try again shortly.'
      case 'not_configured':
        return 'Profile stats are not available right now.'
      case 'bad_request':
        return 'That player profile link is not valid.'
      default:
        break
    }
  }

  return getExpectedErrorMessage(error, 'Could not load this profile.')
}
