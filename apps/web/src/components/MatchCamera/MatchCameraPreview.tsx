import { Box } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

export interface MatchCameraPreviewProps {
  /** Unused for display; crop canvas is internal. Kept for call-site compatibility. */
  canvasRef?: RefObject<HTMLCanvasElement | null>
  stream: MediaStream | null
  /** When set, shows a linked remote feed instead of the local crop preview. */
  remoteStream?: MediaStream | null
}

/** Local 1:1 crop preview — only shown inside camera settings. */
export const MatchCameraPreview = ({ stream, remoteStream = null }: MatchCameraPreviewProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const displayStream = remoteStream ?? stream

  useEffect(() => {
    const video = videoRef.current
    if (video === null) {
      return undefined
    }

    video.srcObject = displayStream
    if (displayStream !== null) {
      void (async () => {
        try {
          await video.play()
        } catch {
          // ignore autoplay failure inside settings
        }
      })()
    }

    return () => {
      video.srcObject = null
    }
  }, [displayStream])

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
          display: displayStream !== null ? 'block' : 'none',
          objectFit: 'contain',
        }}
      />
      {displayStream === null ? (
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
    </Box>
  )
}
