import { Box, Button, Stack, Text } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react'
import {
  panCropFromPreviewDrag,
  previewPointFromClient,
  previewPointerDistance,
  previewPointerMidpoint,
  zoomCropFromPreviewPinch,
  zoomCropFromPreviewWheel,
} from '../../lib/camera/cropPreviewGestures'
import type { PreviewPointer } from '../../lib/camera/cropPreviewGestures'
import type { CameraCrop, CropSquareSource } from '../../lib/camera/cropSquare'

export interface MatchCameraPreviewProps {
  /** Unused for display; crop canvas is internal. Kept for call-site compatibility. */
  canvasRef?: RefObject<HTMLCanvasElement | null>
  stream: MediaStream | null
  /** Drawn over the video (e.g. awaken control while transmit is paused). */
  overlay?: ReactNode
  crop?: CameraCrop
  sourceSize?: CropSquareSource | null
  onCropChange?: (crop: CameraCrop) => void
}

interface PinchSession {
  startDistance: number
  startZoom: number
  startCrop: CameraCrop
}

/** Local 1:1 crop preview — settings menu and in-match pause PiP. */
export const MatchCameraPreview = ({
  stream,
  overlay = null,
  crop,
  sourceSize = null,
  onCropChange,
}: MatchCameraPreviewProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const previewRef = useRef<HTMLDivElement | null>(null)
  const cropRef = useRef(crop)
  const sourceSizeRef = useRef(sourceSize)
  const onCropChangeRef = useRef(onCropChange)
  const pointersRef = useRef(new Map<number, PreviewPointer>())
  const pinchRef = useRef<PinchSession | null>(null)
  cropRef.current = crop
  sourceSizeRef.current = sourceSize
  onCropChangeRef.current = onCropChange

  const interactive = crop !== undefined && onCropChange !== undefined && overlay === null

  useEffect(() => {
    const video = videoRef.current
    if (video === null) {
      return undefined
    }

    video.srcObject = stream
    if (stream !== null) {
      void (async () => {
        try {
          await video.play()
        } catch {
          // ignore autoplay failure
        }
      })()
    }

    return () => {
      video.srcObject = null
    }
  }, [stream])

  useEffect(() => {
    const preview = previewRef.current
    if (preview === null || !interactive) {
      return undefined
    }

    const onWheel = (event: WheelEvent): void => {
      const currentCrop = cropRef.current
      const currentSource = sourceSizeRef.current
      const changeCrop = onCropChangeRef.current
      if (currentCrop === undefined || currentSource === null || changeCrop === undefined) {
        return
      }

      event.preventDefault()
      const bounds = preview.getBoundingClientRect()
      changeCrop(
        zoomCropFromPreviewWheel(
          currentCrop,
          currentSource,
          event.deltaY,
          previewPointFromClient(event.clientX, event.clientY, bounds),
        ),
      )
    }

    preview.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      preview.removeEventListener('wheel', onWheel)
    }
  }, [interactive])

  const emitCrop = (next: CameraCrop): void => {
    cropRef.current = next
    onCropChangeRef.current?.(next)
  }

  const previewSize = (): number => previewRef.current?.getBoundingClientRect().width ?? 0

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!interactive || sourceSizeRef.current === null || cropRef.current === undefined) {
      return
    }

    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Some environments report pointerdown without an active pointer.
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointersRef.current.size === 2) {
      const [first, second] = [...pointersRef.current.values()]
      if (first !== undefined && second !== undefined) {
        pinchRef.current = {
          startDistance: previewPointerDistance(first, second),
          startZoom: cropRef.current.zoom,
          startCrop: cropRef.current,
        }
      }
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!interactive) {
      return
    }

    const previous = pointersRef.current.get(event.pointerId)
    if (previous === undefined) {
      return
    }

    const currentCrop = cropRef.current
    const currentSource = sourceSizeRef.current
    if (currentCrop === undefined || currentSource === null) {
      return
    }

    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pointersRef.current.size >= 2) {
      const [first, second] = [...pointersRef.current.values()]
      const pinch = pinchRef.current
      if (first === undefined || second === undefined || pinch === null) {
        return
      }

      const preview = previewRef.current
      if (preview === null) {
        return
      }

      const midpoint = previewPointerMidpoint(first, second)
      emitCrop(
        zoomCropFromPreviewPinch(
          pinch.startCrop,
          currentSource,
          pinch.startDistance,
          previewPointerDistance(first, second),
          pinch.startZoom,
          previewPointFromClient(midpoint.x, midpoint.y, preview.getBoundingClientRect()),
        ),
      )
      return
    }

    emitCrop(
      panCropFromPreviewDrag(
        currentCrop,
        currentSource,
        event.clientX - previous.x,
        event.clientY - previous.y,
        previewSize(),
      ),
    )
  }

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) {
      pinchRef.current = null
    }
  }

  return (
    <Box
      ref={previewRef}
      position="relative"
      w="full"
      aspectRatio="1 / 1"
      borderRadius="lg"
      overflow="hidden"
      bg="black"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      css={{
        touchAction: interactive ? 'none' : undefined,
        cursor: interactive && stream !== null ? 'grab' : undefined,
      }}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? endPointer : undefined}
      onPointerCancel={interactive ? endPointer : undefined}
    >
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        style={{
          width: '100%',
          height: '100%',
          display: stream !== null ? 'block' : 'none',
          objectFit: 'contain',
          pointerEvents: 'none',
        }}
      />
      {stream === null ? (
        <Box
          position="absolute"
          inset={0}
          display="flex"
          alignItems="center"
          justifyContent="center"
          color="whiteAlpha.500"
          fontSize="sm"
        >
          No preview
        </Box>
      ) : null}
      {overlay}
    </Box>
  )
}

export interface TransmitPausedOverlayProps {
  onAwaken: () => void
}

/** Full-bleed pause notice + awaken control over a local camera preview. */
export const TransmitPausedOverlay = ({ onAwaken }: TransmitPausedOverlayProps) => (
  <Box
    position="absolute"
    inset={0}
    display="flex"
    alignItems="center"
    justifyContent="center"
    px={3}
    bg="blackAlpha.700"
  >
    <Stack gap={2} align="center" textAlign="center" maxW="16rem">
      <Text fontSize="sm" color="whiteAlpha.900" lineHeight="1.4">
        Live feed paused for this visit
      </Text>
      <Button colorPalette="blue" size="sm" onClick={onAwaken}>
        Awaken camera
      </Button>
    </Stack>
  </Box>
)
