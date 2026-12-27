type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext
}

type AudioSessionType =
  'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'

type NavigatorWithAudioSession = Navigator & {
  audioSession?: { type: AudioSessionType }
}

export interface PlaybackHandle {
  stop: () => void
  ended: Promise<void>
  durationSeconds: number
}

let playbackContext: AudioContext | null = null
let captureSessionCount = 0
const bufferCache = new Map<string, Promise<AudioBuffer>>()

const getAudioContextConstructor = (): typeof AudioContext | null => {
  if (typeof window === 'undefined') {
    return null
  }

  const win = window as WindowWithWebkitAudio
  return window.AudioContext ?? win.webkitAudioContext ?? null
}

export const isPlaybackAvailable = (): boolean => getAudioContextConstructor() !== null

const getAudioSession = (): { type: AudioSessionType } | null => {
  if (typeof navigator === 'undefined') {
    return null
  }

  return (navigator as NavigatorWithAudioSession).audioSession ?? null
}

const applyMixFriendlyAudioSession = (): void => {
  const session = getAudioSession()

  if (session === null) {
    return
  }

  if (captureSessionCount > 0) {
    if (session.type !== 'auto' && session.type !== 'play-and-record') {
      session.type = 'auto'
    }
    return
  }

  session.type = 'ambient'
}

export const beginCaptureSession = (): void => {
  captureSessionCount += 1
  applyMixFriendlyAudioSession()
}

export const endCaptureSession = (): void => {
  captureSessionCount = Math.max(0, captureSessionCount - 1)
  applyMixFriendlyAudioSession()
}

export const getCaptureSessionCountForTests = (): number => captureSessionCount

const ensurePlaybackContext = (): AudioContext | null => {
  const AudioContextCtor = getAudioContextConstructor()

  if (AudioContextCtor === null) {
    return null
  }

  if (playbackContext === null || playbackContext.state === 'closed') {
    playbackContext = new AudioContextCtor()
  }

  return playbackContext
}

export const unlockPlaybackContext = async (): Promise<AudioContext | null> => {
  const context = ensurePlaybackContext()

  if (context === null) {
    return null
  }

  applyMixFriendlyAudioSession()

  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch {
      // Autoplay policy can still block until a later gesture.
    }
  }

  return context
}

const decodeUrl = async (context: AudioContext, url: string): Promise<AudioBuffer> => {
  const cached = bufferCache.get(url)

  if (cached !== undefined) {
    return cached
  }

  const pending = (async () => {
    const response = await fetch(url)
    const data = await response.arrayBuffer()
    return context.decodeAudioData(data.slice(0))
  })()

  bufferCache.set(url, pending)

  try {
    return await pending
  } catch (error) {
    bufferCache.delete(url)
    throw error
  }
}

const preloadPlaybackUrl = async (context: AudioContext, url: string): Promise<void> => {
  try {
    await decodeUrl(context, url)
  } catch {
    // Missing or undecodable assets should not block later playback attempts.
  }
}

export const preloadPlaybackUrls = (urls: readonly string[]): void => {
  void (async () => {
    const context = await unlockPlaybackContext()

    if (context === null) {
      return
    }

    await Promise.all(urls.map((url) => preloadPlaybackUrl(context, url)))
  })()
}

export const playPlaybackUrl = async (
  url: string,
  volume: number,
): Promise<PlaybackHandle | null> => {
  const context = await unlockPlaybackContext()

  if (context === null) {
    return null
  }

  try {
    const buffer = await decodeUrl(context, url)
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = volume
    source.connect(gain)
    gain.connect(context.destination)

    let stopped = false
    const ended = new Promise<void>((resolve) => {
      source.onended = () => {
        resolve()
      }
    })

    source.start()

    return {
      durationSeconds: buffer.duration,
      ended,
      stop: () => {
        if (stopped) {
          return
        }

        stopped = true

        try {
          source.stop()
        } catch {
          // The source may already have ended.
        }
      },
    }
  } catch {
    return null
  }
}

export const resetPlaybackContextForTests = (): void => {
  playbackContext = null
  captureSessionCount = 0
  bufferCache.clear()
}
