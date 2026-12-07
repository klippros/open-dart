import { Box, Button, Stack, Text } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

export interface MatchCameraPreviewProps {
  /** Unused for display; crop canvas is internal. Kept for call-site compatibility. */
  canvasRef?: RefObject<HTMLCanvasElement | null>
  stream: MediaStream | null
  /** Drawn over the video (e.g. awaken control while transmit is paused). */
  overlay?: ReactNode
}

/** Local 1:1 crop preview — settings menu and in-match pause PiP. */
export const MatchCameraPreview = ({ stream, overlay = null }: MatchCameraPreviewProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)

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

  return (
    <Box
      position="relative"
      w="full"
      aspectRatio="1 / 1"
      borderRadius="lg"
      overflow="hidden"
      bg="black"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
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
