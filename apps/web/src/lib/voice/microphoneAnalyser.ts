import { beginCaptureSession, endCaptureSession } from '../audio/playbackContext'

export interface MicrophoneAnalyser {
  getLevel: () => number
  dispose: () => void
}

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext
}

/**
 * Optional audio-level meter via getUserMedia + AnalyserNode.
 * Failure must not block speech recognition.
 */
export const createMicrophoneAnalyser = async (): Promise<MicrophoneAnalyser | null> => {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return null
  }

  if (typeof navigator === 'undefined' || navigator.mediaDevices?.getUserMedia === undefined) {
    return null
  }

  beginCaptureSession()
  let stream: MediaStream | null = null

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const win = window as WindowWithWebkitAudio
    const AudioContextCtor = window.AudioContext ?? win.webkitAudioContext

    if (AudioContextCtor === undefined) {
      for (const track of stream.getTracks()) {
        track.stop()
      }

      endCaptureSession()
      return null
    }

    const context = new AudioContextCtor()
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)
    const data = new Uint8Array(analyser.frequencyBinCount)
    let disposed = false

    return {
      getLevel: () => {
        analyser.getByteTimeDomainData(data)
        let sum = 0

        for (const sample of data) {
          const centered = (sample - 128) / 128
          sum += centered * centered
        }

        return Math.min(1, Math.sqrt(sum / data.length) * 4)
      },
      dispose: () => {
        if (disposed || stream === null) {
          return
        }

        disposed = true

        for (const track of stream.getTracks()) {
          track.stop()
        }

        void context.close()
        endCaptureSession()
      },
    }
  } catch {
    if (stream !== null) {
      for (const track of stream.getTracks()) {
        track.stop()
      }
    }

    endCaptureSession()
    return null
  }
}
