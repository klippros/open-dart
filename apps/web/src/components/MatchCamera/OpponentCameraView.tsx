import { Box, IconButton, Spinner, Stack, Text } from '@chakra-ui/react'
import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef, useState } from 'react'
import { undoButtonHeight } from '../../layout'
import { scoringActionTypeProps } from '../../scoringType'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { ViewOpponentCameraButton } from './ViewOpponentCameraButton'

export interface OpponentCameraViewProps {
  stream: MediaStream | null
  /** Explains why the live feed stopped. */
  statusMessage?: string | null
  /** Opponent paused outbound after the inactivity timer for this visit. */
  inactivityPaused?: boolean
  canRefreshConnection?: boolean
  onRefreshConnection?: () => void
  undoDisabled: boolean
  onUndo: () => void
  onStopWatching: () => void
}

/** Live opponent feed that replaces the score picker while watching. */
export const OpponentCameraView = ({
  stream,
  statusMessage = null,
  inactivityPaused = false,
  canRefreshConnection = false,
  onRefreshConnection,
  undoDisabled,
  onUndo,
  onStopWatching,
}: OpponentCameraViewProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [remoteLive, setRemoteLive] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (video === null) {
      return undefined
    }

    video.srcObject = stream
    if (stream === null) {
      setRemoteLive(false)
      return () => {
        video.srcObject = null
      }
    }

    const tracks = stream.getVideoTracks()
    const refreshLive = (): void => {
      const live = tracks.some((track) => track.readyState === 'live' && !track.muted)
      setRemoteLive(live)
    }
    refreshLive()

    const onEnded = (): void => {
      setRemoteLive(false)
    }
    const onMute = (): void => {
      setRemoteLive(false)
    }
    const onUnmute = (): void => {
      refreshLive()
    }

    for (const track of tracks) {
      track.addEventListener('ended', onEnded)
      track.addEventListener('mute', onMute)
      track.addEventListener('unmute', onUnmute)
    }

    void (async () => {
      try {
        await video.play()
      } catch {
        // Autoplay can fail until a gesture; the watch button already was one.
      }
    })()

    return () => {
      for (const track of tracks) {
        track.removeEventListener('ended', onEnded)
        track.removeEventListener('mute', onMute)
        track.removeEventListener('unmute', onUnmute)
      }
      video.srcObject = null
    }
  }, [stream])

  const connecting = stream === null || (!remoteLive && !inactivityPaused)
  const showErrorOverlay = statusMessage !== null
  const showConnectingOverlay = !showErrorOverlay && connecting
  const showInactivityOverlay = inactivityPaused && statusMessage === null && stream !== null
  const showRefreshButton =
    showErrorOverlay && canRefreshConnection && onRefreshConnection !== undefined

  return (
    <Stack gap={3} h="full" minH={0}>
      <Box
        flex="1"
        minH={0}
        w="full"
        display="flex"
        alignItems="flex-end"
        justifyContent="center"
        css={{ containerType: 'size' }}
      >
        <Box
          position="relative"
          aspectRatio="1 / 1"
          w="min(100cqw, 100cqh)"
          borderRadius="xl"
          overflow="hidden"
          bg="black"
          borderWidth="1px"
          borderColor="whiteAlpha.200"
          flexShrink={0}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              filter: showInactivityOverlay ? 'grayscale(1) brightness(0.55)' : undefined,
            }}
          />
          {showErrorOverlay ? (
            <Box
              position="absolute"
              inset={0}
              display="flex"
              alignItems="center"
              justifyContent="center"
              px={4}
              textAlign="center"
              role="status"
              bg="blackAlpha.750"
            >
              <Stack gap={4} align="center" maxW="18rem">
                <Text fontSize="sm" color="red.300" lineHeight="1.45">
                  {statusMessage}
                </Text>
                {showRefreshButton && onRefreshConnection !== undefined ? (
                  <ViewOpponentCameraButton
                    label="Refresh connection"
                    onView={onRefreshConnection}
                  />
                ) : null}
              </Stack>
            </Box>
          ) : null}
          {showConnectingOverlay ? (
            <Box
              position="absolute"
              inset={0}
              display="flex"
              alignItems="center"
              justifyContent="center"
              px={4}
              textAlign="center"
              color="whiteAlpha.700"
              fontSize="sm"
              pointerEvents="none"
              role="status"
              bg={remoteLive ? undefined : 'blackAlpha.700'}
            >
              <Spinner size="md" color="whiteAlpha.800" borderWidth="2px" aria-label="Connecting" />
            </Box>
          ) : null}
          {showInactivityOverlay ? (
            <Box
              position="absolute"
              inset={0}
              display="flex"
              alignItems="center"
              justifyContent="center"
              px={5}
              textAlign="center"
              pointerEvents="none"
              role="status"
              bg="blackAlpha.450"
            >
              <Text fontSize="sm" color="whiteAlpha.900" lineHeight="1.45" maxW="16rem">
                Feed paused for this visit. It resumes on their next turn.
              </Text>
            </Box>
          ) : null}
          <IconButton
            aria-label="Stop seeing camera"
            position="absolute"
            top={2}
            right={2}
            size="sm"
            variant="solid"
            borderRadius="full"
            bg="blackAlpha.500"
            color="white"
            backdropFilter="blur(4px)"
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            lineHeight={0}
            _hover={{ bg: 'blackAlpha.700' }}
            onClick={onStopWatching}
            css={{
              '& svg': {
                display: 'block',
                margin: 0,
              },
            }}
          >
            <FontAwesomeIcon icon={faXmark} />
          </IconButton>
        </Box>
      </Box>
      <PressScaleButton
        flexShrink={0}
        variant="cta"
        h={undoButtonHeight}
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onClick={onUndo}
      >
        Undo
      </PressScaleButton>
    </Stack>
  )
}
