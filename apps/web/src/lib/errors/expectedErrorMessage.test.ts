import { describe, expect, it } from 'vitest'
import { ProfileApiError } from '../profile/profileApi'
import { getExpectedProfileLoadMessage } from './expectedErrorMessage'

describe('getExpectedProfileLoadMessage', () => {
  it('maps common profile failures to clear copy', () => {
    expect(getExpectedProfileLoadMessage(new ProfileApiError('x', 404, 'not_found'))).toBe(
      'That player profile could not be found.',
    )
    expect(getExpectedProfileLoadMessage(new TypeError('Failed to fetch'))).toBe(
      'Could not reach the server. Check your connection and try again.',
    )
  })
})
