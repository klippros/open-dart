import { Box, Button, Heading, Slider, Stack, Text } from '@chakra-ui/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CameraStreamStatus, cameraStreamStatusLabel } from '../lib/camera/cameraPrivacyNotice'
import {
  CameraMessageKind,
  CameraSocketRole,
  parseIncomingCameraMessage,
  toCameraClientPayload,
} from '../lib/camera/cameraProtocol'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../lib/camera/cameraProtocol'
import { CAMERA_ZOOM_MAX, CAMERA_ZOOM_MIN } from '../lib/camera/cropSquare'
import { buildExactVideoConstraints, isExactDeviceFailure } from '../lib/camera/selectExactDevice'
import { useCroppedCameraTrack } from '../lib/camera/useCroppedCameraTrack'
import {
  createPeerConnection,
  PeerPathKind,
  replaceOutboundVideoTrack,
  shouldSignalIceCandidate,
} from '../lib/camera/webrtcPeers'
import { ContentContainer } from '../components/ContentContainer'
import { MatchCameraPreview } from '../components/MatchCamera/MatchCameraPreview'
import { buildCameraWebSocketUrl } from '../lib/matchServer/api'

/**
 * Dedicated publisher page for a linked phone/tab.
 * No match controls, scores, or account UI — video crop and streaming only.
 */
export const MatchCameraPage = () => {
  const [params] = useSearchParams()
  const token = params.get('token')
  const matchId = params.get('matchId')

  const [status, setStatus] = useState<'connecting' | 'ready' | 'error'>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [, setCameraId] = useState<string | null>(null)
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [rawStream, setRawStream] = useState<MediaStream | null>(null)
  const [zoom, setZoom] = useState(CAMERA_ZOOM_MIN)
  const [viewerWatching, setViewerWatching] = useState(false)
  const [isOwnerTurn, setIsOwnerTurn] = useState(false)
  const [streamStatus, setStreamStatus] = useState(CameraStreamStatus.NotStreaming)
  const [publishing, setPublishing] = useState(false)

  const socketRef = useRef<WebSocket | null>(null)
  const opponentPcRef = useRef<RTCPeerConnection | null>(null)
  const samePlayerPcRef = useRef<RTCPeerConnection | null>(null)
  const iceServersRef = useRef<RTCIceServer[]>([])
  const ownerUserIdRef = useRef<string | null>(null)
  const publishingRef = useRef(false)
  const viewerWatchingRef = useRef(false)
  const isOwnerTurnRef = useRef(false)
  const croppedTrackRef = useRef<MediaStreamTrack | null>(null)

  const { canvasRef, croppedTrack, previewStream } = useCroppedCameraTrack({
    sourceStream: rawStream,
    zoom,
    active: true,
  })

  croppedTrackRef.current = croppedTrack
  publishingRef.current = publishing
  viewerWatchingRef.current = viewerWatching
  isOwnerTurnRef.current = isOwnerTurn
  ownerUserIdRef.current = ownerUserId

  const sendCamera = useCallback((message: OutgoingCameraMessage) => {
    const socket = socketRef.current
    if (socket === null || socket.readyState !== WebSocket.OPEN) {
      return
    }
    socket.send(JSON.stringify(toCameraClientPayload(message)))
  }, [])

  const closePeer = useCallback(() => {
    const connection = opponentPcRef.current
    opponentPcRef.current = null
    connection?.close()
    const samePlayer = samePlayerPcRef.current
    samePlayerPcRef.current = null
    samePlayer?.close()
  }, [])

  useEffect(() => {
    if (token === null || matchId === null) {
      setStatus('error')
      setError('Missing camera pairing link')
      return undefined
    }

    const socket = new WebSocket(buildCameraWebSocketUrl(matchId, token))
    socketRef.current = socket

    const handleMessage = async (message: IncomingCameraMessage): Promise<void> => {
      switch (message.kind) {
        case CameraMessageKind.CameraLinked:
          setCameraId(message.cameraId)
          setOwnerUserId(message.userId)
          ownerUserIdRef.current = message.userId
          if (message.iceServers !== undefined && message.iceServers.length > 0) {
            iceServersRef.current = message.iceServers
          }
          if (message.activePlayerId !== undefined) {
            const onTurn = message.activePlayerId === message.userId
            setIsOwnerTurn(onTurn)
            isOwnerTurnRef.current = onTurn
          }
          break
        case CameraMessageKind.TurnUpdate: {
          const owner = ownerUserIdRef.current
          const onTurn = owner !== null && message.activePlayerId === owner
          setIsOwnerTurn(onTurn)
          isOwnerTurnRef.current = onTurn
          if (message.matchStatus === 'completed' || message.matchStatus === 'cancelled') {
            setPublishing(false)
            publishingRef.current = false
            closePeer()
            setError('Match ended')
          }
          if (message.playMode === 'asynchronous') {
            setPublishing(false)
            publishingRef.current = false
            closePeer()
            setError('Camera is not available in async play')
          }
          break
        }
        case CameraMessageKind.TurnCredentials:
          iceServersRef.current = message.iceServers
          break
        case CameraMessageKind.WatchStart:
          setViewerWatching(true)
          viewerWatchingRef.current = true
          break
        case CameraMessageKind.WatchStop:
          setViewerWatching(false)
          viewerWatchingRef.current = false
          closePeer()
          setStreamStatus(CameraStreamStatus.NotStreaming)
          break
        case CameraMessageKind.WebrtcOffer: {
          const isSamePlayer = message.fromUserId === ownerUserIdRef.current
          const path = isSamePlayer ? PeerPathKind.SamePlayerDirect : PeerPathKind.OpponentRelay
          let connection = isSamePlayer ? samePlayerPcRef.current : opponentPcRef.current
          if (connection === null) {
            connection = createPeerConnection(path, isSamePlayer ? [] : iceServersRef.current)
            if (isSamePlayer) {
              samePlayerPcRef.current = connection
            } else {
              opponentPcRef.current = connection
            }
            connection.onicecandidate = (event) => {
              if (event.candidate === null) {
                return
              }
              if (!shouldSignalIceCandidate(path, event.candidate)) {
                return
              }
              sendCamera({
                kind: CameraMessageKind.WebrtcIce,
                targetUserId: message.fromUserId,
                targetRole: CameraSocketRole.Player,
                candidate: event.candidate.toJSON(),
              })
            }
          }
          await connection.setRemoteDescription({ type: 'offer', sdp: message.sdp })
          const shouldSend = isSamePlayer
            ? publishingRef.current && croppedTrackRef.current !== null
            : publishingRef.current &&
              viewerWatchingRef.current &&
              isOwnerTurnRef.current &&
              croppedTrackRef.current !== null
          await replaceOutboundVideoTrack(connection, shouldSend ? croppedTrackRef.current : null)
          const answer = await connection.createAnswer()
          await connection.setLocalDescription(answer)
          sendCamera({
            kind: CameraMessageKind.WebrtcAnswer,
            targetUserId: message.fromUserId,
            targetRole: CameraSocketRole.Player,
            sdp: answer.sdp ?? '',
          })
          break
        }
        case CameraMessageKind.WebrtcAnswer: {
          const connection = opponentPcRef.current ?? samePlayerPcRef.current
          if (connection !== null) {
            await connection.setRemoteDescription({ type: 'answer', sdp: message.sdp })
          }
          break
        }
        case CameraMessageKind.WebrtcIce: {
          const connection = opponentPcRef.current ?? samePlayerPcRef.current
          if (connection === null) {
            break
          }
          const candidate =
            typeof message.candidate === 'string'
              ? { candidate: message.candidate }
              : message.candidate
          try {
            await connection.addIceCandidate(candidate)
          } catch {
            // ignore
          }
          break
        }
        case CameraMessageKind.CameraEnded:
          setPublishing(false)
          publishingRef.current = false
          closePeer()
          setStreamStatus(CameraStreamStatus.NotStreaming)
          setError('Camera session ended')
          break
        case CameraMessageKind.Presence:
        case CameraMessageKind.PairingCreated:
          break
        default:
          break
      }
    }

    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') {
        return
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(event.data)
      } catch {
        return
      }
      const message = parseIncomingCameraMessage(parsed)
      if (message === null) {
        return
      }
      void handleMessage(message)
    }

    socket.onopen = () => {
      setStatus('ready')
    }

    socket.onerror = () => {
      setStatus('error')
      setError('Camera connection failed')
    }

    socket.onclose = () => {
      setPublishing(false)
      publishingRef.current = false
      closePeer()
    }

    return () => {
      socket.close()
      socketRef.current = null
      closePeer()
    }
  }, [closePeer, matchId, sendCamera, token])

  useEffect(() => {
    const connection = opponentPcRef.current
    const shouldSend = publishing && viewerWatching && isOwnerTurn && croppedTrack !== null
    setStreamStatus(
      publishing && viewerWatching
        ? shouldSend
          ? CameraStreamStatus.StreamingLive
          : CameraStreamStatus.ConnectedPaused
        : CameraStreamStatus.NotStreaming,
    )
    if (connection !== null) {
      void replaceOutboundVideoTrack(connection, shouldSend ? croppedTrack : null)
    }
  }, [croppedTrack, isOwnerTurn, publishing, viewerWatching])

  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden' && publishingRef.current) {
        setIsOwnerTurn(false)
        isOwnerTurnRef.current = false
        const connection = opponentPcRef.current
        if (connection !== null) {
          void replaceOutboundVideoTrack(connection, null)
        }
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const startCamera = async (): Promise<void> => {
    setError(null)
    try {
      let chosen = deviceId
      if (chosen === null) {
        const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        const probeId = probe.getVideoTracks()[0]?.getSettings().deviceId ?? null
        probe.getTracks().forEach((track) => {
          track.stop()
        })
        if (probeId === null) {
          setError('No camera available')
          return
        }
        chosen = probeId
        setDeviceId(chosen)
      }

      const stream = await navigator.mediaDevices.getUserMedia(buildExactVideoConstraints(chosen))
      const track = stream.getVideoTracks()[0]
      track?.addEventListener('ended', () => {
        setPublishing(false)
        publishingRef.current = false
        setError('Camera became unavailable')
        sendCamera({ kind: CameraMessageKind.ClearConfirmed })
      })
      setRawStream(stream)
      setPublishing(true)
      publishingRef.current = true
      // The match browser announces this cameraId after camera_linked.
    } catch (openError) {
      if (isExactDeviceFailure(openError)) {
        setError('That camera is unavailable. Reopen this page and choose again.')
        return
      }
      setError(openError instanceof Error ? openError.message : 'Unable to open camera')
    }
  }

  const stopCamera = (): void => {
    setPublishing(false)
    publishingRef.current = false
    rawStream?.getTracks().forEach((track) => {
      track.stop()
    })
    setRawStream(null)
    closePeer()
    // Closing the camera socket clears the confirmed publisher on the Durable Object.
    socketRef.current?.close()
    socketRef.current = null
    setStreamStatus(CameraStreamStatus.NotStreaming)
  }

  if (status === 'error' && rawStream === null && !publishing) {
    return (
      <ContentContainer py={10}>
        <Text color="red.300">{error ?? 'Camera pairing failed'}</Text>
      </ContentContainer>
    )
  }

  return (
    <ContentContainer py={6}>
      <Stack gap={4} maxW="420px" mx="auto">
        <Heading size="lg" color="white">
          Open Dart camera
        </Heading>
        <Text fontSize="sm" color="whiteAlpha.700">
          Keep this page open in the foreground while streaming. This device only publishes video —
          it is not a match player.
        </Text>
        <Text fontSize="xs" color="whiteAlpha.600">
          {cameraStreamStatusLabel(streamStatus)}
          {status === 'connecting' ? ' · connecting…' : null}
        </Text>
        <MatchCameraPreview canvasRef={canvasRef} stream={previewStream} />
        <Stack gap={2}>
          <Text fontSize="sm" color="whiteAlpha.800">
            Zoom
          </Text>
          <Slider.Root
            min={CAMERA_ZOOM_MIN}
            max={CAMERA_ZOOM_MAX}
            step={0.1}
            value={[zoom]}
            onValueChange={(details) => {
              const next = details.value[0]
              if (typeof next === 'number') {
                setZoom(next)
              }
            }}
          >
            <Slider.Control>
              <Slider.Track bg="whiteAlpha.200">
                <Slider.Range bg="blue.400" />
              </Slider.Track>
              <Slider.Thumbs />
            </Slider.Control>
          </Slider.Root>
        </Stack>
        {error !== null ? (
          <Text fontSize="sm" color="red.300">
            {error}
          </Text>
        ) : null}
        <Box display="flex" gap={2}>
          {!publishing ? (
            <Button
              flex="1"
              colorPalette="blue"
              onClick={() => {
                void startCamera()
              }}
            >
              Start publishing
            </Button>
          ) : (
            <Button flex="1" variant="outline" color="whiteAlpha.800" onClick={stopCamera}>
              Stop publishing
            </Button>
          )}
        </Box>
      </Stack>
    </ContentContainer>
  )
}
