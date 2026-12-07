import { useEffect, useRef, useState } from 'react'
import {
  CAMERA_OUTPUT_FPS,
  CAMERA_OUTPUT_SIZE,
  CAMERA_ZOOM_MIN,
  drawCenteredCrop,
} from './cropSquare'

export interface UseCroppedCameraTrackOptions {
  /** Raw camera stream from getUserMedia. */
  sourceStream: MediaStream | null
  zoom: number
  /** When false, the canvas loop pauses and the track stops producing new frames. */
  active: boolean
}

export interface UseCroppedCameraTrackResult {
  /** Off-DOM crop canvas; preview should prefer `previewStream`. */
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  croppedTrack: MediaStreamTrack | null
  previewStream: MediaStream | null
}

/**
 * Draws a centered 1:1 crop into an internal canvas and exposes a captureStream
 * track. The canvas lives off-DOM so capture keeps working when the camera menu
 * is closed (opponent watch) and does not race React preview mounts.
 */
export const useCroppedCameraTrack = ({
  sourceStream,
  zoom,
  active,
}: UseCroppedCameraTrackOptions): UseCroppedCameraTrackResult => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeRef = useRef(active)
  const paintFrameRef = useRef<(() => void) | null>(null)
  const wasActiveRef = useRef(active)
  activeRef.current = active
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const [croppedTrack, setCroppedTrack] = useState<MediaStreamTrack | null>(null)
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null)

  useEffect(() => {
    if (sourceStream === null) {
      setCroppedTrack(null)
      setPreviewStream(null)
      paintFrameRef.current = null
      return undefined
    }

    const video = document.createElement('video')
    video.muted = true
    video.defaultMuted = true
    video.playsInline = true
    video.setAttribute('playsinline', 'true')
    video.setAttribute('webkit-playsinline', 'true')
    video.srcObject = sourceStream

    const canvas = document.createElement('canvas')
    canvas.width = CAMERA_OUTPUT_SIZE
    canvas.height = CAMERA_OUTPUT_SIZE
    canvasRef.current = canvas

    let captureStream: MediaStream | null = null
    let frameId: number | null = null
    let cancelled = false
    let lastDrawMs = 0
    const frameIntervalMs = 1000 / CAMERA_OUTPUT_FPS

    const stopLoop = (): void => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId)
        frameId = null
      }
    }

    const paintFrame = (): void => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        return
      }
      const ctx = canvas.getContext('2d')
      if (ctx === null) {
        return
      }
      drawCenteredCrop(ctx, video, zoomRef.current, CAMERA_OUTPUT_SIZE)
    }
    paintFrameRef.current = paintFrame

    const draw = (now: number): void => {
      if (cancelled) {
        return
      }

      frameId = requestAnimationFrame(draw)

      if (!activeRef.current || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        return
      }

      if (now - lastDrawMs < frameIntervalMs) {
        return
      }

      lastDrawMs = now
      paintFrame()
    }

    const start = async (): Promise<void> => {
      try {
        await video.play()
      } catch {
        if (!cancelled) {
          setCroppedTrack(null)
          setPreviewStream(null)
        }
        return
      }

      if (cancelled) {
        return
      }

      // Wait until the camera has real dimensions before capturing.
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        await new Promise<void>((resolve) => {
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            resolve()
            return
          }
          const onReady = (): void => {
            video.removeEventListener('loadeddata', onReady)
            resolve()
          }
          video.addEventListener('loadeddata', onReady)
        })
      }

      if (cancelled) {
        return
      }

      // Seed one frame before captureStream so peers never latch onto a blank canvas.
      paintFrame()
      captureStream = canvas.captureStream(CAMERA_OUTPUT_FPS)
      const [track] = captureStream.getVideoTracks()
      setCroppedTrack(track ?? null)
      setPreviewStream(captureStream)
      frameId = requestAnimationFrame(draw)
    }

    void start()

    return () => {
      cancelled = true
      stopLoop()
      video.pause()
      video.srcObject = null
      captureStream?.getTracks().forEach((track) => {
        track.stop()
      })
      canvasRef.current = null
      paintFrameRef.current = null
      setCroppedTrack(null)
      setPreviewStream(null)
    }
  }, [sourceStream])

  useEffect(() => {
    zoomRef.current = Math.max(CAMERA_ZOOM_MIN, zoom)
  }, [zoom])

  useEffect(() => {
    const becameActive = active && !wasActiveRef.current
    wasActiveRef.current = active
    if (becameActive) {
      paintFrameRef.current?.()
    }
  }, [active])

  return { canvasRef, croppedTrack, previewStream }
}
