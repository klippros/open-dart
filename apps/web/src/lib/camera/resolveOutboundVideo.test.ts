import { describe, expect, it } from 'vitest'
import { resolveShouldSendOutboundVideo } from './resolveOutboundVideo'

describe('resolveShouldSendOutboundVideo', () => {
  it('sends only on the local turn while the opponent is watching and a track exists', () => {
    expect(
      resolveShouldSendOutboundVideo({
        hasConfirmedCamera: true,
        opponentWatching: true,
        isLocalTurn: true,
        hasCroppedTrack: true,
      }),
    ).toBe(true)
  })

  it('pauses when it is not the local turn', () => {
    expect(
      resolveShouldSendOutboundVideo({
        hasConfirmedCamera: true,
        opponentWatching: true,
        isLocalTurn: false,
        hasCroppedTrack: true,
      }),
    ).toBe(false)
  })

  it('sends nothing when the opponent is not watching', () => {
    expect(
      resolveShouldSendOutboundVideo({
        hasConfirmedCamera: true,
        opponentWatching: false,
        isLocalTurn: true,
        hasCroppedTrack: true,
      }),
    ).toBe(false)
  })
})
