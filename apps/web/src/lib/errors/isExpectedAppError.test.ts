import { describe, expect, it } from 'vitest'
import { MatchServerApiError } from '../matchServer/api'
import { ProfileApiError } from '../profile/profileApi'
import { FollowApiError } from '../social/followApi'
import { InviteApiError } from '../social/inviteApi'
import { isExpectedAppError, isNetworkError } from './isExpectedAppError'

describe('isNetworkError', () => {
  it('treats failed fetch TypeErrors as network errors', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true)
    expect(isNetworkError(new Error('network request failed'))).toBe(true)
  })
})

describe('isExpectedAppError', () => {
  it('keeps known domain failures expected', () => {
    expect(isExpectedAppError(new ProfileApiError('missing', 404, 'not_found'))).toBe(true)
    expect(isExpectedAppError(new ProfileApiError('auth', 401, 'unauthorized'))).toBe(true)
    expect(isExpectedAppError(new MatchServerApiError('busy', 409, 'conflict'))).toBe(true)
    expect(isExpectedAppError(new FollowApiError('limit', 'follow_limit'))).toBe(true)
    expect(isExpectedAppError(new InviteApiError('rate', 'rate_limited'))).toBe(true)
    expect(
      isExpectedAppError(new InviteApiError('Unable to complete that invite action.', 'unknown')),
    ).toBe(true)
  })

  it('treats parse/server unknowns as unexpected', () => {
    expect(isExpectedAppError(new ProfileApiError('bad json', 500, 'server_error'))).toBe(false)
    expect(isExpectedAppError(new FollowApiError('weird', 'unknown'))).toBe(false)
    expect(isExpectedAppError(new Error('boom'))).toBe(false)
  })
})
