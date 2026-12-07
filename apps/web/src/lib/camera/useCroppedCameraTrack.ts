import { useEffect, useRef, useState } from 'react'
import {
  CAMERA_OUTPUT_FPS,
  CAMERA_ZOOM_MIN,
  drawCenteredCrop,
  resolveCenteredCropWindow,
  resolveCropOutputSize,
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
 * track. Canvas size matches the real crop (never upscales past source side).
 */
export const useCroppedCameraTrack = ({
  sourceStream,
  zoom,
  active,
}: UseCroppedCameraTrackOptions): UseCroppedCameraTrackResult => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeRef = useRef(active)
  const paintFrameRef = useRef<(() => void) | null>(null)
  const ensureLoopRef = useRef<(() => void) | null>(null)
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
      ensureLoopRef.current = null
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

    const syncCanvasSize = (): number => {
      const width = video.videoWidth
      const height = video.videoHeight
      if (width <= 0 || height <= 0) {
        return canvas.width > 0 ? canvas.width : resolveCropOutputSize(0)
      }
      const crop = resolveCenteredCropWindow({ width, height }, zoomRef.current)
      const size = resolveCropOutputSize(crop.sw)
      if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size
        canvas.height = size
      }
      return size
    }

    const paintFrame = (): void => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        return
      }
      const ctx = canvas.getContext('2d')
      if (ctx === null) {
        return
      }
      const size = syncCanvasSize()
      drawCenteredCrop(ctx, video, zoomRef.current, size)
    }
    paintFrameRef.current = paintFrame

    const draw = (now: number): void => {
      if (cancelled) {
        return
      }

      if (!activeRef.current) {
        frameId = null
        return
      }

      frameId = requestAnimationFrame(draw)

      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        return
      }

      if (now - lastDrawMs < frameIntervalMs) {
        return
      }

      lastDrawMs = now
      paintFrame()
    }

    const ensureLoop = (): void => {
      if (cancelled || !activeRef.current || frameId !== null) {
        return
      }
      frameId = requestAnimationFrame(draw)
    }
    ensureLoopRef.current = ensureLoop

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

      paintFrame()
      captureStream = canvas.captureStream(CAMERA_OUTPUT_FPS)
      const [track] = captureStream.getVideoTracks()
      setCroppedTrack(track ?? null)
      setPreviewStream(captureStream)
      ensureLoop()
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
      ensureLoopRef.current = null
      setCroppedTrack(null)
      setPreviewStream(null)
    }
  }, [sourceStream])

  useEffect(() => {
    zoomRef.current = Math.max(CAMERA_ZOOM_MIN, zoom)
    paintFrameRef.current?.()
  }, [zoom])

  useEffect(() => {
    const becameActive = active && !wasActiveRef.current
    wasActiveRef.current = active
    if (becameActive) {
      paintFrameRef.current?.()
      ensureLoopRef.current?.()
    }
  }, [active])

  return { canvasRef, croppedTrack, previewStream }
}
