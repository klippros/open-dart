import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  UI_SOUND_SEQUENCE_STAGGER_MS,
  cancelUiSoundSequence,
  playUiSoundSequence,
} from './playUiSounds'

const playPlaybackUrl = vi.fn<(url: string, volume: number) => Promise<null>>(() =>
  Promise.resolve(null),
)

vi.mock('../audio/playbackContext', () => ({
  playPlaybackUrl: (url: string, volume: number) => playPlaybackUrl(url, volume),
  preloadPlaybackUrls: vi.fn(),
}))

describe('playUiSoundSequence', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    playPlaybackUrl.mockClear()
    vi.stubGlobal('window', globalThis)
  })

  afterEach(() => {
    cancelUiSoundSequence()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('plays the first sound immediately and staggers the rest', () => {
    playUiSoundSequence(['hit', 'hit', 'miss'])

    expect(playPlaybackUrl).toHaveBeenCalledTimes(1)
    expect(playPlaybackUrl.mock.calls[0]?.[0]).toContain('hit-chime.mp3')

    vi.advanceTimersByTime(UI_SOUND_SEQUENCE_STAGGER_MS - 1)
    expect(playPlaybackUrl).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1)
    expect(playPlaybackUrl).toHaveBeenCalledTimes(2)
    expect(playPlaybackUrl.mock.calls[1]?.[0]).toContain('hit-chime.mp3')

    vi.advanceTimersByTime(UI_SOUND_SEQUENCE_STAGGER_MS)
    expect(playPlaybackUrl).toHaveBeenCalledTimes(3)
    expect(playPlaybackUrl.mock.calls[2]?.[0]).toContain('miss-swoosh.mp3')
  })

  it('cancels a pending sequence when a new one starts', () => {
    playUiSoundSequence(['hit', 'miss', 'miss'])
    expect(playPlaybackUrl).toHaveBeenCalledTimes(1)

    playUiSoundSequence(['miss'])
    expect(playPlaybackUrl).toHaveBeenCalledTimes(2)
    expect(playPlaybackUrl.mock.calls[1]?.[0]).toContain('miss-swoosh.mp3')

    vi.advanceTimersByTime(UI_SOUND_SEQUENCE_STAGGER_MS * 3)
    expect(playPlaybackUrl).toHaveBeenCalledTimes(2)
  })

  it('cancels a pending sequence via cancelUiSoundSequence', () => {
    playUiSoundSequence(['hit', 'miss'])
    expect(playPlaybackUrl).toHaveBeenCalledTimes(1)

    cancelUiSoundSequence()
    vi.advanceTimersByTime(UI_SOUND_SEQUENCE_STAGGER_MS * 2)
    expect(playPlaybackUrl).toHaveBeenCalledTimes(1)
  })

  it('does nothing for an empty sequence', () => {
    playUiSoundSequence([])
    expect(playPlaybackUrl).not.toHaveBeenCalled()
  })
})
