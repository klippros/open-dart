import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  beginCaptureSession,
  endCaptureSession,
  getCaptureSessionCountForTests,
  playPlaybackUrl,
  resetPlaybackContextForTests,
  unlockPlaybackContext,
} from './playbackContext'

describe('playbackContext', () => {
  const resume = vi.fn(() => Promise.resolve())
  const decodeAudioData = vi.fn(() => Promise.resolve({ duration: 0.2 } as AudioBuffer))
  const start = vi.fn()
  const stop = vi.fn()
  const connect = vi.fn()
  let createdContexts = 0

  beforeEach(() => {
    resetPlaybackContextForTests()
    createdContexts = 0
    resume.mockClear()
    decodeAudioData.mockClear()
    start.mockClear()
    stop.mockClear()
    connect.mockClear()

    class FakeAudioContext {
      state: AudioContextState = 'suspended'
      destination = {}
      resume = resume.mockImplementation(async () => {
        this.state = 'running'
      })
      decodeAudioData = decodeAudioData
      createBufferSource = () => ({
        buffer: null,
        connect,
        start,
        stop,
        onended: null as (() => void) | null,
      })
      createGain = () => ({
        gain: { value: 1 },
        connect,
      })

      constructor() {
        createdContexts += 1
      }
    }

    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
        }),
      ),
    )
  })

  afterEach(() => {
    resetPlaybackContextForTests()
    vi.unstubAllGlobals()
  })

  it('unlocks a shared context on the first gesture', async () => {
    await unlockPlaybackContext()
    await unlockPlaybackContext()

    expect(createdContexts).toBe(1)
    expect(resume).toHaveBeenCalledTimes(1)
  })

  it('plays decoded buffers through the shared context', async () => {
    const handle = await playPlaybackUrl('/sounds/hit-chime.mp3', 0.7)

    expect(handle).not.toBeNull()
    expect(decodeAudioData).toHaveBeenCalledTimes(1)
    expect(start).toHaveBeenCalledTimes(1)

    await playPlaybackUrl('/sounds/hit-chime.mp3', 0.7)
    expect(decodeAudioData).toHaveBeenCalledTimes(1)
  })

  it('sets ambient audio when Safari exposes audioSession and capture is idle', async () => {
    const audioSession = { type: 'playback' as const }
    vi.stubGlobal('navigator', { audioSession })

    await unlockPlaybackContext()

    expect(audioSession.type).toBe('ambient')
  })

  it('leaves the audio session alone while capture is active', async () => {
    const audioSession = { type: 'play-and-record' as 'play-and-record' | 'auto' | 'ambient' }
    vi.stubGlobal('navigator', { audioSession })

    beginCaptureSession()
    await unlockPlaybackContext()

    expect(getCaptureSessionCountForTests()).toBe(1)
    expect(audioSession.type).toBe('play-and-record')

    audioSession.type = 'ambient'
    endCaptureSession()

    expect(getCaptureSessionCountForTests()).toBe(0)
    expect(audioSession.type).toBe('ambient')
  })
})
