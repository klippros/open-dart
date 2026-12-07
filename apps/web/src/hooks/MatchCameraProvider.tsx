import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CameraStreamStatus } from '../lib/camera/cameraPrivacyNotice'
import { CameraMessageKind, CameraSocketRole } from '../lib/camera/cameraProtocol'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../lib/camera/cameraProtocol'
import { CAMERA_MENU_EXTERNAL_VALUE } from '../lib/camera/cameraMenuSelection'
import { CAMERA_ZOOM_MIN } from '../lib/camera/cropSquare'
import { resolveShouldSendOutboundVideo } from '../lib/camera/resolveOutboundVideo'
import {
  buildExactVideoConstraints,
  CameraDeviceStatus,
  findConfirmedDevice,
  firstAvailableCameraDeviceId,
  isExactDeviceFailure,
  listVideoInputDevices,
  mapVideoInputsToOptions,
} from '../lib/camera/selectExactDevice'
import type { CameraDeviceOption } from '../lib/camera/selectExactDevice'
import { useCroppedCameraTrack } from '../lib/camera/useCroppedCameraTrack'
import {
  applySenderBitrateCap,
  collectRemoteVideoStream,
  createPeerConnection,
  findOutboundVideoSender,
  PeerPathKind,
  replaceOutboundVideoTrack,
  shouldRelaxOpponentIce,
  shouldSignalIceCandidate,
} from '../lib/camera/webrtcPeers'
import {
  describeSelectedCandidatePair,
  formatPeerConnectionStatus,
  logCameraWebRtc,
  summarizeIceServers,
} from '../lib/camera/webrtcDebug'
import {
  buildCameraPairingAbsoluteUrl,
  createCameraPairing,
  fetchTurnCredentials,
} from '../lib/matchServer/api'
import { MatchCameraContext, MatchCameraSourceKind } from './matchCameraContext'
import type { MatchCameraConfirmedSource, MatchCameraSessionBinding } from './matchCameraContext'

const stopStreamTracks = (stream: MediaStream | null): void => {
  stream?.getTracks().forEach((track) => {
    track.stop()
  })
}

export const MatchCameraProvider = ({ children }: { children: ReactNode }) => {
  const [binding, setBinding] = useState<MatchCameraSessionBinding | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [localDevices, setLocalDevices] = useState<CameraDeviceOption[]>([])
  const [linkedCameras, setLinkedCameras] = useState<MatchCameraConfirmedSource[]>([])
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null)
  const [confirmedSource, setConfirmedSource] = useState<MatchCameraConfirmedSource | null>(null)
  const [zoom, setZoom] = useState(CAMERA_ZOOM_MIN)
  const [privacyNoticeAccepted, setPrivacyNoticeAccepted] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [peerConnectionStatus, setPeerConnectionStatus] = useState<string | null>(null)
  const [rawStream, setRawStream] = useState<MediaStream | null>(null)
  const [opponentCameraAvailable, setOpponentCameraAvailable] = useState(false)
  const [watchingOpponent, setWatchingOpponent] = useState(false)
  const [opponentWantsToWatch, setOpponentWantsToWatch] = useState(false)
  const [opponentRemoteStream, setOpponentRemoteStream] = useState<MediaStream | null>(null)
  const [pairingUrl, setPairingUrl] = useState<string | null>(null)
  const [streamStatus, setStreamStatus] = useState(CameraStreamStatus.NotStreaming)

  const opponentPcRef = useRef<RTCPeerConnection | null>(null)
  const samePlayerPcRef = useRef<RTCPeerConnection | null>(null)
  const iceServersRef = useRef<RTCIceServer[]>([])
  const opponentRelayOnlyRef = useRef(true)
  const watchingRef = useRef(false)
  const confirmedRef = useRef<MatchCameraConfirmedSource | null>(null)
  const menuOpenRef = useRef(false)
  const bindingRef = useRef(binding)
  const opponentWantsToWatchRef = useRef(false)
  const croppedTrackRef = useRef<MediaStreamTrack | null>(null)
  const [linkedPreviewStream, setLinkedPreviewStream] = useState<MediaStream | null>(null)
  bindingRef.current = binding
  confirmedRef.current = confirmedSource
  watchingRef.current = watchingOpponent
  menuOpenRef.current = menuOpen

  const available = binding !== null && binding.matchActive && binding.playModeSynchronous

  // Keep drawing whenever a local camera is confirmed and someone may watch.
  // Gating on isLocalTurn left the canvas black between turns / after pause,
  // so the first frames after replaceTrack were empty.
  const cropActive =
    menuOpen || (confirmedSource?.kind === MatchCameraSourceKind.Local && opponentWantsToWatch)

  const { canvasRef, croppedTrack, previewStream } = useCroppedCameraTrack({
    sourceStream: rawStream,
    zoom,
    active: cropActive,
  })
  croppedTrackRef.current = croppedTrack

  const isTransmitting =
    streamStatus === CameraStreamStatus.StreamingLive && confirmedSource !== null

  const sendCamera = useCallback((message: OutgoingCameraMessage) => {
    bindingRef.current?.sendCameraMessage(message)
  }, [])

  const pendingOpponentIceRef = useRef<RTCIceCandidateInit[]>([])
  const opponentRemoteDescriptionReadyRef = useRef(false)
  const cameraHandleChainRef = useRef(Promise.resolve())

  const resetOpponentIceBuffer = useCallback(() => {
    pendingOpponentIceRef.current = []
    opponentRemoteDescriptionReadyRef.current = false
  }, [])

  const flushOpponentIce = useCallback(async (connection: RTCPeerConnection) => {
    opponentRemoteDescriptionReadyRef.current = true
    const pending = pendingOpponentIceRef.current
    pendingOpponentIceRef.current = []
    for (const candidate of pending) {
      try {
        await connection.addIceCandidate(candidate)
      } catch {
        // Ignore stale candidates after close / rollback.
      }
    }
  }, [])

  const queueOpponentIce = useCallback(
    async (connection: RTCPeerConnection, candidate: RTCIceCandidateInit) => {
      if (!opponentRemoteDescriptionReadyRef.current) {
        pendingOpponentIceRef.current.push(candidate)
        return
      }
      try {
        await connection.addIceCandidate(candidate)
      } catch {
        // Ignore stale candidates after close / rollback.
      }
    },
    [],
  )

  const closeOpponentPeer = useCallback(() => {
    const connection = opponentPcRef.current
    opponentPcRef.current = null
    resetOpponentIceBuffer()
    if (connection !== null) {
      connection.onicecandidate = null
      connection.ontrack = null
      connection.onconnectionstatechange = null
      connection.oniceconnectionstatechange = null
      connection.close()
    }
    setOpponentRemoteStream(null)
    setPeerConnectionStatus(null)
  }, [resetOpponentIceBuffer])

  const closeSamePlayerPeer = useCallback(() => {
    const connection = samePlayerPcRef.current
    samePlayerPcRef.current = null
    if (connection !== null) {
      connection.onicecandidate = null
      connection.ontrack = null
      connection.close()
    }
    setLinkedPreviewStream(null)
  }, [])

  const rawStreamRef = useRef<MediaStream | null>(null)
  rawStreamRef.current = rawStream

  const stopLocalCapture = useCallback(() => {
    stopStreamTracks(rawStreamRef.current)
    rawStreamRef.current = null
    setRawStream(null)
  }, [])

  const clearConfirmedInternal = useCallback(
    (announce: boolean) => {
      if (announce && confirmedRef.current !== null) {
        sendCamera({ kind: CameraMessageKind.ClearConfirmed })
      }
      setConfirmedSource(null)
      confirmedRef.current = null
      stopLocalCapture()
      setStreamStatus(CameraStreamStatus.NotStreaming)
      setPendingDeviceId(null)
      setPrivacyNoticeAccepted(false)
      setPreviewError(null)
      setPairingUrl(null)
    },
    [sendCamera, stopLocalCapture],
  )

  const openExactDevice = useCallback(
    (deviceId: string): Promise<MediaStream> =>
      navigator.mediaDevices.getUserMedia(buildExactVideoConstraints(deviceId)),
    [],
  )

  const refreshDevices = useCallback(async (options?: { requestPermission?: boolean }) => {
    if (typeof navigator === 'undefined' || navigator.mediaDevices === undefined) {
      setLocalDevices([])
      return
    }

    const requestPermission = options?.requestPermission === true

    try {
      // Only probe getUserMedia when the camera menu is open — never on match load.
      const devices = requestPermission
        ? await listVideoInputDevices()
        : mapVideoInputsToOptions(await navigator.mediaDevices.enumerateDevices())
      setLocalDevices(devices)
      if (requestPermission) {
        setPendingDeviceId((current) => {
          if (current !== null || confirmedRef.current !== null) {
            return current
          }
          return firstAvailableCameraDeviceId(devices)
        })
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setPreviewError('Camera permission denied')
      }
      if (requestPermission) {
        setLocalDevices([])
      }
    }
  }, [])

  const bindMatchSession = useCallback(
    (session: MatchCameraSessionBinding | null) => {
      setBinding(session)
      if (session === null || !session.matchActive || !session.playModeSynchronous) {
        setMenuOpen(false)
        setWatchingOpponent(false)
        watchingRef.current = false
        opponentWantsToWatchRef.current = false
        setOpponentWantsToWatch(false)
        setOpponentCameraAvailable(false)
        setPairingUrl(null)
        setLinkedCameras([])
        closeOpponentPeer()
        closeSamePlayerPeer()
        clearConfirmedInternal(false)
      }
    },
    [clearConfirmedInternal, closeOpponentPeer, closeSamePlayerPeer],
  )

  const startSamePlayerPreview = useCallback(async () => {
    const session = bindingRef.current
    if (session === null || confirmedRef.current?.kind !== MatchCameraSourceKind.Linked) {
      return
    }

    closeSamePlayerPeer()
    const connection = createPeerConnection(PeerPathKind.SamePlayerDirect, [])
    samePlayerPcRef.current = connection
    connection.onicecandidate = (event) => {
      if (event.candidate === null) {
        return
      }
      sendCamera({
        kind: CameraMessageKind.WebrtcIce,
        targetUserId: session.currentUserId,
        targetRole: CameraSocketRole.Camera,
        candidate: event.candidate.toJSON(),
      })
    }
    connection.ontrack = (event) => {
      const [stream] = event.streams
      setLinkedPreviewStream(stream ?? new MediaStream([event.track]))
    }
    connection.addTransceiver('video', { direction: 'recvonly' })
    const offer = await connection.createOffer()
    await connection.setLocalDescription(offer)
    sendCamera({
      kind: CameraMessageKind.WebrtcOffer,
      targetUserId: session.currentUserId,
      targetRole: CameraSocketRole.Camera,
      sdp: offer.sdp ?? '',
    })
  }, [closeSamePlayerPeer, sendCamera])

  useEffect(() => {
    if (menuOpen && confirmedSource?.kind === MatchCameraSourceKind.Linked && binding !== null) {
      void startSamePlayerPreview()
      return () => {
        closeSamePlayerPeer()
      }
    }

    closeSamePlayerPeer()
    return undefined
  }, [binding, closeSamePlayerPeer, confirmedSource, menuOpen, startSamePlayerPreview])

  const confirmPendingLocal = useCallback(async () => {
    if (
      pendingDeviceId === null ||
      pendingDeviceId === CAMERA_MENU_EXTERNAL_VALUE ||
      linkedCameras.some((camera) => camera.id === pendingDeviceId)
    ) {
      return
    }

    setPrivacyNoticeAccepted(true)
    stopLocalCapture()
    setPreviewError(null)

    try {
      const stream = await openExactDevice(pendingDeviceId)
      const track = stream.getVideoTracks()[0]
      if (track === undefined) {
        stopStreamTracks(stream)
        setPreviewError('Camera track unavailable')
        return
      }

      track.addEventListener('ended', () => {
        setPreviewError('Confirmed camera became unavailable')
        setLocalDevices((current) =>
          current.map((device) =>
            device.deviceId === pendingDeviceId
              ? { ...device, status: CameraDeviceStatus.Unavailable }
              : device,
          ),
        )
        clearConfirmedInternal(true)
      })

      setRawStream(stream)
      const label =
        findConfirmedDevice(
          mapVideoInputsToOptions(await navigator.mediaDevices.enumerateDevices()),
          pendingDeviceId,
        )?.label ?? 'Camera'
      const source: MatchCameraConfirmedSource = {
        kind: MatchCameraSourceKind.Local,
        id: pendingDeviceId,
        label,
      }
      setConfirmedSource(source)
      confirmedRef.current = source
      sendCamera({ kind: CameraMessageKind.AnnounceConfirmed, cameraId: pendingDeviceId })
      await refreshDevices()
    } catch (error) {
      if (isExactDeviceFailure(error)) {
        setPreviewError('That camera is unavailable. Choose and confirm another camera.')
        setLocalDevices((current) =>
          current.map((device) =>
            device.deviceId === pendingDeviceId
              ? { ...device, status: CameraDeviceStatus.Unavailable }
              : device,
          ),
        )
        return
      }

      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setPreviewError('Camera permission denied')
        return
      }

      setPreviewError(error instanceof Error ? error.message : 'Unable to open camera')
    }
  }, [
    clearConfirmedInternal,
    linkedCameras,
    openExactDevice,
    pendingDeviceId,
    refreshDevices,
    sendCamera,
    stopLocalCapture,
  ])

  const clearConfirmed = useCallback(() => {
    clearConfirmedInternal(true)
  }, [clearConfirmedInternal])

  const ensureIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    const matchId = bindingRef.current?.matchId
    if (matchId === undefined) {
      throw new Error('Match is not bound for TURN credentials')
    }
    if (iceServersRef.current.length > 0) {
      return iceServersRef.current
    }
    const response = await fetchTurnCredentials(matchId)
    if (response.iceServers.length === 0) {
      throw new Error('TURN returned no ICE servers')
    }
    iceServersRef.current = response.iceServers
    return response.iceServers
  }, [])

  const publishPeerStatus = useCallback((connection: RTCPeerConnection, note?: string) => {
    const status = formatPeerConnectionStatus(connection)
    setPeerConnectionStatus(note === undefined ? status : `${status} · ${note}`)
    logCameraWebRtc('peer-state', { status, note })
  }, [])

  const adoptOpponentRemoteStream = useCallback(
    (connection: RTCPeerConnection, reason: string): boolean => {
      if (opponentPcRef.current !== connection) {
        return false
      }
      const stream = collectRemoteVideoStream(connection)
      if (stream === null) {
        logCameraWebRtc('receivers-empty', {
          reason,
          receivers: connection.getReceivers().map((receiver) => ({
            kind: receiver.track?.kind ?? null,
            muted: receiver.track?.muted ?? null,
            readyState: receiver.track?.readyState ?? null,
          })),
          transceivers: connection.getTransceivers().map((entry) => ({
            direction: entry.direction,
            currentDirection: entry.currentDirection,
            mid: entry.mid,
            senderTrack: entry.sender.track?.kind ?? null,
            receiverTrack: entry.receiver.track?.kind ?? null,
          })),
        })
        return false
      }
      logCameraWebRtc('adopt-remote-stream', {
        reason,
        tracks: stream.getVideoTracks().map((track) => ({
          id: track.id,
          muted: track.muted,
          readyState: track.readyState,
        })),
      })
      setOpponentRemoteStream(stream)
      setPreviewError(null)
      setPeerConnectionStatus(null)
      return true
    },
    [],
  )

  const wireOpponentConnection = useCallback(
    (connection: RTCPeerConnection, remoteUserId: string) => {
      publishPeerStatus(connection, 'wired')

      connection.onicecandidate = (event) => {
        if (
          !shouldSignalIceCandidate(PeerPathKind.OpponentRelay, event.candidate, {
            relayOnly: opponentRelayOnlyRef.current,
          })
        ) {
          logCameraWebRtc('ice-drop', {
            type: event.candidate?.type ?? null,
            relayOnly: opponentRelayOnlyRef.current,
          })
          return
        }
        if (event.candidate === null) {
          logCameraWebRtc('ice-complete')
          return
        }
        sendCamera({
          kind: CameraMessageKind.WebrtcIce,
          targetUserId: remoteUserId,
          candidate: event.candidate.toJSON(),
        })
      }

      connection.ontrack = (event) => {
        const [stream] = event.streams
        logCameraWebRtc('ontrack', {
          muted: event.track.muted,
          readyState: event.track.readyState,
          streams: event.streams.length,
        })
        setOpponentRemoteStream(stream ?? new MediaStream([event.track]))
        setPreviewError(null)
        setPeerConnectionStatus(null)
      }

      connection.onconnectionstatechange = () => {
        publishPeerStatus(connection)
        const state = connection.connectionState
        if (state === 'connected') {
          adoptOpponentRemoteStream(connection, 'pc-connected')
        }
        if (state === 'failed' || state === 'disconnected') {
          setPreviewError(
            state === 'failed' ? 'Camera connection failed' : 'Camera connection interrupted',
          )
        }
      }

      connection.oniceconnectionstatechange = () => {
        publishPeerStatus(connection)
        if (
          connection.iceConnectionState === 'connected' ||
          connection.iceConnectionState === 'completed'
        ) {
          adoptOpponentRemoteStream(connection, 'ice-connected')
        }
        if (connection.iceConnectionState === 'failed') {
          setPreviewError('ICE failed while connecting the camera stream.')
        }
      }

      connection.onsignalingstatechange = () => {
        publishPeerStatus(connection)
        if (connection.signalingState === 'stable') {
          adoptOpponentRemoteStream(connection, 'signaling-stable')
        }
      }

      // Snapshot selected pair once ICE settles or after a stuck timeout.
      void (async () => {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 2500)
        })
        if (opponentPcRef.current !== connection) {
          return
        }
        const adopted = adoptOpponentRemoteStream(connection, 'post-connect-poll')
        if (adopted) {
          return
        }
        const pair = await describeSelectedCandidatePair(connection)
        publishPeerStatus(
          connection,
          pair === null ? 'no-selected-pair-yet' : `${pair} · connected but no remote video track`,
        )
      })()
    },
    [adoptOpponentRemoteStream, publishPeerStatus, sendCamera],
  )

  const startWatchingAsViewer = useCallback(async () => {
    const session = bindingRef.current
    if (session === null || session.opponentUserId === null) {
      return
    }

    closeOpponentPeer()
    try {
      const iceServers = await ensureIceServers()
      const relax = shouldRelaxOpponentIce(iceServers)
      opponentRelayOnlyRef.current = !relax
      logCameraWebRtc('viewer-start', {
        ice: summarizeIceServers(iceServers),
        relayOnly: opponentRelayOnlyRef.current,
        opponentUserId: session.opponentUserId,
      })
      setPeerConnectionStatus(
        `minted ${summarizeIceServers(iceServers)} · relayOnly=${String(opponentRelayOnlyRef.current)}`,
      )
      const connection = createPeerConnection(PeerPathKind.OpponentRelay, iceServers)
      opponentPcRef.current = connection
      wireOpponentConnection(connection, session.opponentUserId)
      // Viewer receives only — still need a transceiver so offer/answer works.
      connection.addTransceiver('video', { direction: 'recvonly' })
      const offer = await connection.createOffer()
      await connection.setLocalDescription(offer)
      publishPeerStatus(connection, 'offer-sent')
      sendCamera({
        kind: CameraMessageKind.WebrtcOffer,
        targetUserId: session.opponentUserId,
        sdp: offer.sdp ?? '',
      })
      window.setTimeout(() => {
        if (opponentPcRef.current !== connection) {
          return
        }
        if (connection.signalingState === 'have-local-offer') {
          const stuck = 'still have-local-offer after 3s — publisher never answered'
          publishPeerStatus(connection, stuck)
          logCameraWebRtc('answer-timeout', { status: formatPeerConnectionStatus(connection) })
          setPreviewError('Camera connection timed out waiting for the opponent.')
        }
      }, 3000)
    } catch (error) {
      logCameraWebRtc('viewer-start-failed', {
        message: error instanceof Error ? error.message : String(error),
      })
      setPreviewError(error instanceof Error ? error.message : 'Unable to start camera watch')
      setWatchingOpponent(false)
      watchingRef.current = false
      closeOpponentPeer()
    }
  }, [closeOpponentPeer, ensureIceServers, publishPeerStatus, sendCamera, wireOpponentConnection])

  const setWatchingOpponentPreference = useCallback(
    (watching: boolean) => {
      setWatchingOpponent(watching)
      watchingRef.current = watching
      setPreviewError(null)
      if (watching) {
        iceServersRef.current = []
        sendCamera({ kind: CameraMessageKind.WatchStart })
        void startWatchingAsViewer()
      } else {
        sendCamera({ kind: CameraMessageKind.WatchStop })
        closeOpponentPeer()
      }
    },
    [closeOpponentPeer, sendCamera, startWatchingAsViewer],
  )

  const startLinkedCameraPairing = useCallback(async () => {
    const matchId = bindingRef.current?.matchId
    if (matchId === undefined) {
      return null
    }

    try {
      const pairing = await createCameraPairing(matchId)
      const url = buildCameraPairingAbsoluteUrl(matchId, pairing.token)
      setPairingUrl(url)
      return { url, token: pairing.token }
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : 'Unable to create pairing link')
      return null
    }
  }, [])

  const revokeLinkedCamera = useCallback(
    (cameraId: string) => {
      setLinkedCameras((current) => current.filter((camera) => camera.id !== cameraId))
      if (
        confirmedSource?.kind === MatchCameraSourceKind.Linked &&
        confirmedSource.id === cameraId
      ) {
        clearConfirmed()
      }
    },
    [clearConfirmed, confirmedSource],
  )

  useEffect(() => {
    if (pendingDeviceId !== CAMERA_MENU_EXTERNAL_VALUE && pairingUrl !== null) {
      setPairingUrl(null)
    }
  }, [pairingUrl, pendingDeviceId])

  // Open preview when pending local device changes in the menu.
  useEffect(() => {
    if (!menuOpen || pendingDeviceId === null) {
      return undefined
    }

    if (
      pendingDeviceId === CAMERA_MENU_EXTERNAL_VALUE ||
      linkedCameras.some((camera) => camera.id === pendingDeviceId)
    ) {
      if (confirmedSource?.kind !== MatchCameraSourceKind.Local) {
        stopLocalCapture()
      }
      return undefined
    }

    if (
      confirmedSource?.kind === MatchCameraSourceKind.Local &&
      confirmedSource.id === pendingDeviceId
    ) {
      return undefined
    }

    let cancelled = false
    const open = async (): Promise<void> => {
      try {
        const stream = await openExactDevice(pendingDeviceId)
        if (cancelled) {
          stopStreamTracks(stream)
          return
        }
        stopLocalCapture()
        setRawStream(stream)
        setPreviewError(null)
        await refreshDevices()
      } catch (error) {
        if (cancelled) {
          return
        }
        if (isExactDeviceFailure(error)) {
          setPreviewError('That camera is unavailable')
          return
        }
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          setPreviewError('Camera permission denied')
          return
        }
        setPreviewError(error instanceof Error ? error.message : 'Unable to open camera')
      }
    }

    void open()
    return (): void => {
      cancelled = true
    }
  }, [
    confirmedSource,
    linkedCameras,
    menuOpen,
    openExactDevice,
    pendingDeviceId,
    refreshDevices,
    stopLocalCapture,
  ])

  // Pause outbound track when not our turn or opponent is not watching.
  useEffect(() => {
    const connection = opponentPcRef.current
    const hasConfirmed = confirmedSource !== null
    const localConfirmed = confirmedSource?.kind === MatchCameraSourceKind.Local
    const shouldSend = resolveShouldSendOutboundVideo({
      hasConfirmedCamera: localConfirmed,
      opponentWatching: opponentWantsToWatch,
      isLocalTurn: binding?.isLocalTurn ?? false,
      hasCroppedTrack: croppedTrack !== null,
    })
    // Linked publishers pause on the phone; the match tab mirrors live/paused from turn+watch.
    const linkedLive =
      confirmedSource?.kind === MatchCameraSourceKind.Linked &&
      opponentWantsToWatch &&
      (binding?.isLocalTurn ?? false)

    if (hasConfirmed && opponentWantsToWatch) {
      setStreamStatus(
        localConfirmed
          ? shouldSend
            ? CameraStreamStatus.StreamingLive
            : CameraStreamStatus.ConnectedPaused
          : linkedLive
            ? CameraStreamStatus.StreamingLive
            : CameraStreamStatus.ConnectedPaused,
      )
    } else if (hasConfirmed) {
      setStreamStatus(CameraStreamStatus.NotStreaming)
    }

    if (connection === null || !localConfirmed) {
      return
    }

    void replaceOutboundVideoTrack(connection, shouldSend ? croppedTrack : null)
  }, [binding?.isLocalTurn, confirmedSource, croppedTrack, opponentWantsToWatch])

  // Drain match-socket camera signaling in order (Presence must not drop ICE/offers).
  useEffect(() => {
    if (binding === null) {
      return
    }

    const batch = binding.takeCameraSignals()
    if (batch.length === 0) {
      return
    }

    const handle = async (incoming: IncomingCameraMessage): Promise<void> => {
      switch (incoming.kind) {
        case CameraMessageKind.Presence: {
          const opponentUserId = bindingRef.current?.opponentUserId
          setOpponentCameraAvailable(
            opponentUserId !== null &&
              opponentUserId !== undefined &&
              incoming.cameras.some((entry) => entry.userId === opponentUserId),
          )
          const opponentWatching =
            opponentUserId !== null &&
            opponentUserId !== undefined &&
            incoming.cameras.some(
              (entry) => entry.userId === opponentUserId && entry.viewerWatching,
            )
          opponentWantsToWatchRef.current = opponentWatching
          setOpponentWantsToWatch(opponentWatching)
          // Do not clear local watching from Presence — it races WatchStart
          // (presence can still say viewerWatching=false while the offer is in flight)
          // and tears down the peer connection. WatchStop / CameraEnded own teardown.
          break
        }
        case CameraMessageKind.WatchStart:
          if (incoming.fromUserId === bindingRef.current?.opponentUserId) {
            opponentWantsToWatchRef.current = true
            setOpponentWantsToWatch(true)
            logCameraWebRtc('watch-start-in', { fromUserId: incoming.fromUserId })
            // Do not create a peer connection here — the offer handler owns that.
            // Creating one after an await races the offer and wipes an in-flight PC.
          }
          break
        case CameraMessageKind.WatchStop:
          if (incoming.fromUserId === bindingRef.current?.opponentUserId) {
            opponentWantsToWatchRef.current = false
            setOpponentWantsToWatch(false)
            closeOpponentPeer()
            if (confirmedRef.current !== null) {
              setStreamStatus(CameraStreamStatus.NotStreaming)
            }
          }
          break
        case CameraMessageKind.WebrtcOffer: {
          // Linked phone cameras answer on the camera-ws socket. The match tab
          // must not also answer or the viewer gets two answers / none usable.
          if (confirmedRef.current?.kind === MatchCameraSourceKind.Linked) {
            logCameraWebRtc('offer-ignored-on-match-tab', {
              reason: 'confirmed_source_is_linked_camera',
            })
            break
          }
          const iceServers = await ensureIceServers()
          const relax = shouldRelaxOpponentIce(iceServers)
          opponentRelayOnlyRef.current = !relax
          logCameraWebRtc('offer-in', {
            fromUserId: incoming.fromUserId,
            ice: summarizeIceServers(iceServers),
            relayOnly: opponentRelayOnlyRef.current,
            hasCroppedTrack: croppedTrackRef.current !== null,
            opponentWatching: opponentWantsToWatchRef.current,
            isLocalTurn: bindingRef.current?.isLocalTurn ?? false,
            confirmed: confirmedRef.current?.kind ?? null,
          })
          let connection = opponentPcRef.current
          if (connection === null) {
            // Keep any ICE that arrived while TURN credentials were loading.
            connection = createPeerConnection(PeerPathKind.OpponentRelay, iceServers)
            opponentPcRef.current = connection
            wireOpponentConnection(connection, incoming.fromUserId)
          }
          await connection.setRemoteDescription({ type: 'offer', sdp: incoming.sdp })
          await flushOpponentIce(connection)
          if (confirmedRef.current?.kind === MatchCameraSourceKind.Local) {
            const shouldSend = resolveShouldSendOutboundVideo({
              hasConfirmedCamera: true,
              opponentWatching: opponentWantsToWatchRef.current,
              isLocalTurn: bindingRef.current?.isLocalTurn ?? false,
              hasCroppedTrack: croppedTrackRef.current !== null,
            })
            logCameraWebRtc('publisher-attach', {
              shouldSend,
              trackId: croppedTrackRef.current?.id ?? null,
            })
            await replaceOutboundVideoTrack(connection, shouldSend ? croppedTrackRef.current : null)
          }
          const answer = await connection.createAnswer()
          await connection.setLocalDescription(answer)
          // Encodings exist only after the answer is applied — bitrate cap is safe now.
          const outbound = findOutboundVideoSender(connection)
          if (outbound !== undefined) {
            await applySenderBitrateCap(outbound)
          }
          publishPeerStatus(connection, 'answer-sent')
          sendCamera({
            kind: CameraMessageKind.WebrtcAnswer,
            targetUserId: incoming.fromUserId,
            targetRole: incoming.fromRole,
            sdp: answer.sdp ?? '',
          })
          break
        }
        case CameraMessageKind.WebrtcAnswer: {
          const connection =
            incoming.fromRole === CameraSocketRole.Camera
              ? (samePlayerPcRef.current ?? opponentPcRef.current)
              : opponentPcRef.current
          logCameraWebRtc('answer-in', {
            fromRole: incoming.fromRole,
            hasPc: connection !== null,
          })
          if (connection !== null) {
            await connection.setRemoteDescription({ type: 'answer', sdp: incoming.sdp })
            if (connection === opponentPcRef.current) {
              await flushOpponentIce(connection)
              publishPeerStatus(connection, 'answer-applied')
              adoptOpponentRemoteStream(connection, 'answer-applied')
            }
          }
          break
        }
        case CameraMessageKind.WebrtcIce: {
          const candidate =
            typeof incoming.candidate === 'string'
              ? { candidate: incoming.candidate }
              : incoming.candidate
          const connection =
            incoming.fromRole === CameraSocketRole.Camera
              ? (samePlayerPcRef.current ?? opponentPcRef.current)
              : opponentPcRef.current
          // Buffer opponent ICE even before the peer connection exists (offer may
          // still be awaiting TURN credentials).
          if (
            incoming.fromRole !== CameraSocketRole.Camera &&
            (connection === null || connection === opponentPcRef.current)
          ) {
            if (connection === null) {
              pendingOpponentIceRef.current.push(candidate)
            } else {
              await queueOpponentIce(connection, candidate)
            }
            break
          }
          if (connection === null) {
            break
          }
          try {
            await connection.addIceCandidate(candidate)
          } catch {
            // Ignore late candidates after close.
          }
          break
        }
        case CameraMessageKind.CameraEnded:
          if (
            incoming.userId === undefined ||
            incoming.userId === bindingRef.current?.currentUserId
          ) {
            clearConfirmedInternal(false)
            closeOpponentPeer()
            setWatchingOpponent(false)
            watchingRef.current = false
            opponentWantsToWatchRef.current = false
            setOpponentWantsToWatch(false)
            setOpponentCameraAvailable(false)
          } else if (incoming.userId === bindingRef.current?.opponentUserId) {
            setOpponentCameraAvailable(false)
            setWatchingOpponent(false)
            watchingRef.current = false
            closeOpponentPeer()
          }
          break
        case CameraMessageKind.PairingCreated:
          if (bindingRef.current?.matchId !== undefined) {
            setPairingUrl(buildCameraPairingAbsoluteUrl(bindingRef.current.matchId, incoming.token))
          }
          break
        case CameraMessageKind.CameraLinked: {
          const linked: MatchCameraConfirmedSource = {
            kind: MatchCameraSourceKind.Linked,
            id: incoming.cameraId,
            label: 'Linked camera',
          }
          setLinkedCameras((current) => {
            if (current.some((entry) => entry.id === incoming.cameraId)) {
              return current
            }
            return [...current, linked]
          })
          setConfirmedSource(linked)
          confirmedRef.current = linked
          setPendingDeviceId(incoming.cameraId)
          setPrivacyNoticeAccepted(true)
          stopLocalCapture()
          sendCamera({
            kind: CameraMessageKind.AnnounceConfirmed,
            cameraId: incoming.cameraId,
          })
          setPairingUrl(null)
          break
        }
        case CameraMessageKind.TurnCredentials:
          if (incoming.iceServers.length > 0) {
            iceServersRef.current = incoming.iceServers
          }
          break
        case CameraMessageKind.TurnUpdate:
          break
        default:
          break
      }
    }

    const previous = cameraHandleChainRef.current
    cameraHandleChainRef.current = (async () => {
      try {
        await previous
      } catch {
        // Previous batch failed — keep draining new signaling.
      }
      for (const message of batch) {
        try {
          await handle(message)
        } catch (error) {
          logCameraWebRtc('signal-handler-failed', {
            kind: message.kind,
            message: error instanceof Error ? error.message : String(error),
          })
          setPeerConnectionStatus(
            `handler failed on ${message.kind}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          )
        }
      }
    })()
  }, [
    binding,
    clearConfirmedInternal,
    adoptOpponentRemoteStream,
    closeOpponentPeer,
    ensureIceServers,
    flushOpponentIce,
    publishPeerStatus,
    queueOpponentIce,
    sendCamera,
    stopLocalCapture,
    wireOpponentConnection,
  ])

  // Stop everything when the tab that owns the local camera goes away.
  useEffect(() => {
    const onPageHide = (): void => {
      if (confirmedRef.current?.kind === MatchCameraSourceKind.Local) {
        sendCamera({ kind: CameraMessageKind.ClearConfirmed })
        stopStreamTracks(rawStream)
      }
      closeOpponentPeer()
    }

    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [closeOpponentPeer, rawStream, sendCamera])

  const value = useMemo(
    () => ({
      available,
      menuOpen,
      setMenuOpen,
      localDevices,
      linkedCameras,
      pendingDeviceId,
      setPendingDeviceId,
      confirmedSource,
      confirmPendingLocal,
      clearConfirmed,
      zoom,
      setZoom,
      streamStatus,
      isTransmitting,
      canvasRef,
      previewStream,
      linkedPreviewStream,
      croppedTrack,
      previewError,
      peerConnectionStatus,
      privacyNoticeAccepted,
      setPrivacyNoticeAccepted,
      refreshDevices,
      opponentCameraAvailable,
      watchingOpponent,
      setWatchingOpponent: setWatchingOpponentPreference,
      opponentRemoteStream,
      addLinkedCameraAvailable: available,
      startLinkedCameraPairing,
      pairingUrl,
      revokeLinkedCamera,
      bindMatchSession,
    }),
    [
      available,
      menuOpen,
      localDevices,
      linkedCameras,
      pendingDeviceId,
      confirmedSource,
      confirmPendingLocal,
      clearConfirmed,
      zoom,
      streamStatus,
      isTransmitting,
      canvasRef,
      previewStream,
      linkedPreviewStream,
      croppedTrack,
      previewError,
      peerConnectionStatus,
      privacyNoticeAccepted,
      refreshDevices,
      opponentCameraAvailable,
      watchingOpponent,
      setWatchingOpponentPreference,
      opponentRemoteStream,
      startLinkedCameraPairing,
      pairingUrl,
      revokeLinkedCamera,
      bindMatchSession,
    ],
  )

  return <MatchCameraContext.Provider value={value}>{children}</MatchCameraContext.Provider>
}
