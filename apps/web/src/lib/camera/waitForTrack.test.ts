import { describe, expect, it } from 'vitest'
import { waitForTrack } from './waitForTrack'

describe('waitForTrack', () => {
  it('returns an already-available track immediately', async () => {
    const track = { id: 'ready' } as MediaStreamTrack
    await expect(waitForTrack(() => track, 500)).resolves.toBe(track)
  })

  it('resolves when the track appears before timeout', async () => {
    let track: MediaStreamTrack | null = null
    const pending = waitForTrack(() => track, 500)
    setTimeout(() => {
      track = { id: 'late' } as MediaStreamTrack
    }, 30)
    await expect(pending).resolves.toEqual({ id: 'late' })
  })

  it('returns null when the track never appears', async () => {
    await expect(waitForTrack(() => null, 80)).resolves.toBeNull()
  })
})
