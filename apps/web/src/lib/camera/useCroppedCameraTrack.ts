import { useEffect, useRef, useState } from 'react'
import {
  CAMERA_OUTPUT_FPS,
  clampCameraCrop,
  drawCrop,
  resolveCropOutputSize,
  resolveCropWindow,
} from './cropSquare'
import type { CameraCrop, CropSquareSource } from './cropSquare'

export interface UseCroppedCameraTrackOptions {
  /** Raw camera stream from getUserMedia. */
  sourceStream: MediaStream | null
  crop: CameraCrop
  /** When false, the canvas loop pauses and the track stops producing new frames. */
  active: boolean
}

export interface UseCroppedCameraTrackResult {
  /** Off-DOM crop canvas; preview should prefer `previewStream`. */
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  croppedTrack: MediaStreamTrack | null
  previewStream: MediaStream | null
  sourceSize: CropSquareSource | null
}

/**
 * Draws a zoomed and panned 1:1 crop into an internal canvas and exposes a captureStream
 * track. Canvas size matches the real crop (never upscales past source side).
 */
export const useCroppedCameraTrack = ({
  sourceStream,
  crop,
  active,
}: UseCroppedCameraTrackOptions): UseCroppedCameraTrackResult => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeRef = useRef(active)
  const paintFrameRef = useRef<(() => void) | null>(null)
  const ensureLoopRef = useRef<(() => void) | null>(null)
  const wasActiveRef = useRef(active)
  activeRef.current = active
  const cropRef = useRef(clampCameraCrop(crop))
  cropRef.current = clampCameraCrop(crop)
  const [croppedTrack, setCroppedTrack] = useState<MediaStreamTrack | null>(null)
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null)
  const [sourceSize, setSourceSize] = useState<CropSquareSource | null>(null)

  useEffect(() => {
    if (sourceStream === null) {
      setCroppedTrack(null)
      setPreviewStream(null)
      setSourceSize(null)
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

    const readSourceSize = (): CropSquareSource | null => {
      const width = video.videoWidth
      const height = video.videoHeight
      if (width <= 0 || height <= 0) {
        return null
      }
      return { width, height }
    }

    const syncCanvasSize = (): number => {
      const size = readSourceSize()
      if (size === null) {
        return canvas.width > 0 ? canvas.width : resolveCropOutputSize(0)
      }
      setSourceSize((current) =>
        current !== null && current.width === size.width && current.height === size.height
          ? current
          : size,
      )
      const cropWindow = resolveCropWindow(size, cropRef.current)
      const outputSize = resolveCropOutputSize(cropWindow.sw)
      if (canvas.width !== outputSize || canvas.height !== outputSize) {
        canvas.width = outputSize
        canvas.height = outputSize
      }
      return outputSize
    }

    const paintFrame = (): void => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        return
      }
      const ctx = canvas.getContext('2d')
      if (ctx === null) {
        return
      }
      const outputSize = syncCanvasSize()
      drawCrop(ctx, video, cropRef.current, outputSize)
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
      setSourceSize(null)
    }
  }, [sourceStream])

  useEffect(() => {
    cropRef.current = clampCameraCrop(crop)
    paintFrameRef.current?.()
  }, [crop])

  useEffect(() => {
    const becameActive = active && !wasActiveRef.current
    wasActiveRef.current = active
    if (becameActive) {
      paintFrameRef.current?.()
      ensureLoopRef.current?.()
    }
  }, [active])

  return { canvasRef, croppedTrack, previewStream, sourceSize }
}
