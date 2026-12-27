import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  CameraWatchErrorKind,
  cameraPermissionDeniedMessage,
  cameraPublisherStreamLimitMessage,
  cameraTrackUnavailableMessage,
  cameraUnavailableMessage,
  cameraWatchErrorFromEndReason,
  cameraWatchErrorFromStartFailure,
} from '../lib/camera/cameraErrorCopy'
import { CameraStreamStatus } from '../lib/camera/cameraPrivacyNotice'
import { CameraEndReason, CameraMessageKind } from '../lib/camera/cameraProtocol'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../lib/camera/cameraProtocol'
import { isCameraDraftDirty, resolvePendingDeviceForConfirmed } from '../lib/camera/cameraDraft'
import { DEFAULT_CAMERA_CROP, clampCameraCrop, clampCameraZoom } from '../lib/camera/cropSquare'
import type { CameraCrop } from '../lib/camera/cropSquare'
import { resolveShouldSendOutboundVideo } from '../lib/camera/resolveOutboundVideo'
import {
  buildExactVideoConstraints,
  CameraDeviceStatus,
  findConfirmedDevice,
  isExactDeviceFailure,
  listVideoInputDevices,
  mapVideoInputsToOptions,
  resolvePreferredCameraDeviceId,
} from '../lib/camera/selectExactDevice'
import type { CameraDeviceOption } from '../lib/camera/selectExactDevice'
import { useCroppedCameraTrack } from '../lib/camera/useCroppedCameraTrack'
import {
  applySenderBitrateCap,
  collectRemoteVideoStream,
  createPeerConnection,
  findOutboundVideoSender,
  shouldRelaxOpponentIce,
  shouldSignalIceCandidate,
} from '../lib/camera/webrtcPeers'
import { createOutboundTrackSync } from '../lib/camera/syncOutboundTrack'
import {
  describeSelectedCandidatePair,
  formatPeerConnectionStatus,
  logCameraWebRtc,
  summarizeIceServers,
} from '../lib/camera/webrtcDebug'
import { fetchTurnCredentials } from '../lib/matchServer/api'
import { shouldReuseIceServerCache } from '../lib/camera/iceServerCache'
import { resolveOpponentWatchingFromPresence } from '../lib/camera/resolveOpponentWatchingFromPresence'
import {
  resolveShouldSendOutboundVideoWithPause,
  resolveTransmitPauseTransition,
} from '../lib/camera/transmitPause'
import { waitForTrack } from '../lib/camera/waitForTrack'
import { beginCaptureSession, endCaptureSession } from '../lib/audio/playbackContext'
import {
  cropForDevice,
  loadCameraSettings,
  persistCameraCrop,
} from '../lib/storage/cameraSettingsStore'
import { MatchCameraContext, MatchCameraSourceKind } from './matchCameraContext'
import type { MatchCameraConfirmedSource, MatchCameraSessionBinding } from './matchCameraContext'

const CROPPED_TRACK_WAIT_MS = 1500

enum PeerLeg {
  Viewer = 'viewer',
  Publisher = 'publisher',
}

const stopStreamTracks = (stream: MediaStream | null): void => {
  stream?.getTracks().forEach((track) => {
    track.stop()
  })
}

const stopCapturedStream = (stream: MediaStream | null): void => {
  if (stream === null) {
    return
  }

  stopStreamTracks(stream)
  endCaptureSession()
}

export const MatchCameraProvider = ({ children }: { children: ReactNode }) => {
  const [binding, setBinding] = useState<MatchCameraSessionBinding | null>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [localDevices, setLocalDevices] = useState<CameraDeviceOption[]>([])
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null)
  const [confirmedSource, setConfirmedSource] = useState<MatchCameraConfirmedSource | null>(null)
  /** Crop currently sent to the opponent (only changes on Apply / Start). */
  const [liveCrop, setLiveCrop] = useState<CameraCrop>(DEFAULT_CAMERA_CROP)
  /** Crop edited in the menu; discarded if the menu closes without Apply. */
  const [draftCrop, setDraftCrop] = useState<CameraCrop>(DEFAULT_CAMERA_CROP)
  const [privacyNoticeAccepted, setPrivacyNoticeAccepted] = useState(false)
  const privacyNoticeAcceptedRef = useRef(false)
  const markPrivacyNoticeAccepted = useCallback((accepted: boolean) => {
    privacyNoticeAcceptedRef.current = accepted
    setPrivacyNoticeAccepted(accepted)
  }, [])
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [watchError, setWatchError] = useState<CameraWatchErrorKind | null>(null)
  const watchErrorRef = useRef<CameraWatchErrorKind | null>(null)
  const updateWatchError = useCallback((kind: CameraWatchErrorKind | null) => {
    watchErrorRef.current = kind
    setWatchError(kind)
  }, [])
  /** Confirmed local capture used for the outbound WebRTC track. */
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null)
  /** Menu-only capture while drafting a different local device. */
  const [draftPreviewStream, setDraftPreviewStream] = useState<MediaStream | null>(null)
  const [opponentCameraAvailable, setOpponentCameraAvailable] = useState(false)
  const [watchingOpponent, setWatchingOpponent] = useState(false)
  const [opponentWantsToWatch, setOpponentWantsToWatch] = useState(false)
  const [opponentRemoteStream, setOpponentRemoteStream] = useState<MediaStream | null>(null)
  const [streamStatus, setStreamStatus] = useState(CameraStreamStatus.NotStreaming)
  const [transmitPaused, setTransmitPaused] = useState(false)
  const transmitPausedRef = useRef(false)
  transmitPausedRef.current = transmitPaused
  const [opponentTransmitPaused, setOpponentTransmitPaused] = useState(false)

  const viewerPcRef = useRef<RTCPeerConnection | null>(null)
  const publisherPcRef = useRef<RTCPeerConnection | null>(null)
  const iceServersRef = useRef<RTCIceServer[]>([])
  const iceServersFetchedAtRef = useRef<number | null>(null)
  const transmitSegmentStartedAtRef = useRef<number | null>(null)
  const prevLocalTurnRef = useRef(false)
  const opponentRelayOnlyRef = useRef(true)
  const watchingRef = useRef(false)
  /** True after we successfully told the server we are watching (WatchStart). */
  const serverWatchingRef = useRef(false)
  const confirmedRef = useRef<MatchCameraConfirmedSource | null>(null)
  const menuOpenRef = useRef(false)
  const bindingRef = useRef(binding)
  const opponentWantsToWatchRef = useRef(false)
  const croppedTrackRef = useRef<MediaStreamTrack | null>(null)
  const startWatchingAsViewerRef = useRef<() => Promise<void>>(async () => {})
  const closeViewerPeerRef = useRef<() => void>(() => {})
  const closePublisherPeerRef = useRef<() => void>(() => {})
  bindingRef.current = binding
  confirmedRef.current = confirmedSource
  watchingRef.current = watchingOpponent
  menuOpenRef.current = isMenuOpen

  const available = binding !== null && binding.matchActive && binding.playModeSynchronous

  const draftDirty = isCameraDraftDirty({
    pendingDeviceId,
    draftCrop,
    confirmedSource,
    liveCrop,
  })

  const selectingDraftLocal = pendingDeviceId !== null
  const draftMatchesLiveLocal = confirmedSource !== null && pendingDeviceId === confirmedSource.id

  // Crop while sending, while paused (so the awaken overlay has a feed), or menu preview.
  const wouldSendWithoutTrack =
    confirmedSource !== null &&
    opponentWantsToWatch &&
    (binding?.isLocalTurn ?? false) &&
    !transmitPaused
  const liveCropActive =
    liveStream !== null &&
    confirmedSource !== null &&
    (wouldSendWithoutTrack || transmitPaused || (isMenuOpen && draftMatchesLiveLocal))
  const { croppedTrack, previewStream: livePreviewStream } = useCroppedCameraTrack({
    sourceStream: liveStream,
    crop: liveCrop,
    active: liveCropActive,
  })
  croppedTrackRef.current = croppedTrack

  // Menu preview crop — may use the live camera with the draft crop, or a draft device.
  const menuPreviewSource = isMenuOpen
    ? draftMatchesLiveLocal
      ? liveStream
      : selectingDraftLocal
        ? draftPreviewStream
        : null
    : null
  const {
    canvasRef,
    previewStream: menuPreviewStream,
    sourceSize: menuPreviewSourceSize,
  } = useCroppedCameraTrack({
    sourceStream: menuPreviewSource,
    crop: draftCrop,
    active: isMenuOpen && selectingDraftLocal,
  })
  const previewStream = isMenuOpen && selectingDraftLocal ? menuPreviewStream : livePreviewStream

  const isTransmitting =
    streamStatus === CameraStreamStatus.StreamingLive && confirmedSource !== null

  const sendCamera = useCallback((message: OutgoingCameraMessage) => {
    bindingRef.current?.sendCameraMessage(message)
  }, [])

  const pendingViewerIceRef = useRef<RTCIceCandidateInit[]>([])
  const pendingPublisherIceRef = useRef<RTCIceCandidateInit[]>([])
  const viewerRemoteDescriptionReadyRef = useRef(false)
  const publisherRemoteDescriptionReadyRef = useRef(false)
  const cameraHandleChainRef = useRef(Promise.resolve())
  const outboundTrackSyncRef = useRef(createOutboundTrackSync())
  const viewerIceRestartAttemptedRef = useRef(false)

  const readOutboundGate = useCallback(
    () => ({
      hasConfirmedCamera: confirmedRef.current !== null,
      opponentWatching: opponentWantsToWatchRef.current,
      isLocalTurn: bindingRef.current?.isLocalTurn ?? false,
      hasCroppedTrack: croppedTrackRef.current !== null,
      transmitPaused: transmitPausedRef.current,
      track: croppedTrackRef.current,
    }),
    [],
  )

  const syncPublisherOutbound = useCallback(
    (connection: RTCPeerConnection | null = publisherPcRef.current) =>
      outboundTrackSyncRef.current.sync(
        connection,
        readOutboundGate,
        (pc) => publisherPcRef.current === pc,
      ),
    [readOutboundGate],
  )

  const resetIceBuffer = useCallback((leg: PeerLeg) => {
    if (leg === PeerLeg.Viewer) {
      pendingViewerIceRef.current = []
      viewerRemoteDescriptionReadyRef.current = false
      return
    }
    pendingPublisherIceRef.current = []
    publisherRemoteDescriptionReadyRef.current = false
  }, [])

  const flushIce = useCallback(async (leg: PeerLeg, connection: RTCPeerConnection) => {
    const readyRef =
      leg === PeerLeg.Viewer ? viewerRemoteDescriptionReadyRef : publisherRemoteDescriptionReadyRef
    const pendingRef = leg === PeerLeg.Viewer ? pendingViewerIceRef : pendingPublisherIceRef
    readyRef.current = true
    const pending = pendingRef.current
    pendingRef.current = []
    for (const candidate of pending) {
      try {
        await connection.addIceCandidate(candidate)
      } catch {
        // Ignore stale candidates after close / rollback.
      }
    }
  }, [])

  const queueIce = useCallback(async (leg: PeerLeg, candidate: RTCIceCandidateInit) => {
    const readyRef =
      leg === PeerLeg.Viewer ? viewerRemoteDescriptionReadyRef : publisherRemoteDescriptionReadyRef
    const pendingRef = leg === PeerLeg.Viewer ? pendingViewerIceRef : pendingPublisherIceRef
    const connection = leg === PeerLeg.Viewer ? viewerPcRef.current : publisherPcRef.current
    if (!readyRef.current || connection === null) {
      pendingRef.current.push(candidate)
      return
    }
    try {
      await connection.addIceCandidate(candidate)
    } catch {
      // Ignore stale candidates after close / rollback.
    }
  }, [])

  const closePeerConnection = useCallback((connection: RTCPeerConnection | null) => {
    if (connection === null) {
      return
    }
    connection.onicecandidate = null
    connection.ontrack = null
    connection.onconnectionstatechange = null
    connection.oniceconnectionstatechange = null
    connection.onsignalingstatechange = null
    connection.close()
  }, [])

  const closeViewerPeer = useCallback(() => {
    const connection = viewerPcRef.current
    viewerPcRef.current = null
    viewerIceRestartAttemptedRef.current = false
    resetIceBuffer(PeerLeg.Viewer)
    closePeerConnection(connection)
    setOpponentRemoteStream(null)
  }, [closePeerConnection, resetIceBuffer])

  const closePublisherPeer = useCallback(() => {
    const connection = publisherPcRef.current
    publisherPcRef.current = null
    resetIceBuffer(PeerLeg.Publisher)
    closePeerConnection(connection)
  }, [closePeerConnection, resetIceBuffer])

  const closeAllPeers = useCallback(() => {
    closeViewerPeer()
    closePublisherPeer()
  }, [closePublisherPeer, closeViewerPeer])

  const liveStreamRef = useRef<MediaStream | null>(null)
  liveStreamRef.current = liveStream
  const draftPreviewStreamRef = useRef<MediaStream | null>(null)
  draftPreviewStreamRef.current = draftPreviewStream
  const liveCropRef = useRef(liveCrop)
  liveCropRef.current = liveCrop
  const pendingDeviceIdRef = useRef(pendingDeviceId)
  pendingDeviceIdRef.current = pendingDeviceId
  const menuPreviewSourceSizeRef = useRef(menuPreviewSourceSize)
  menuPreviewSourceSizeRef.current = menuPreviewSourceSize

  const stopLiveCapture = useCallback(() => {
    stopCapturedStream(liveStreamRef.current)
    liveStreamRef.current = null
    setLiveStream(null)
  }, [])

  const stopDraftPreview = useCallback(() => {
    stopCapturedStream(draftPreviewStreamRef.current)
    draftPreviewStreamRef.current = null
    setDraftPreviewStream(null)
  }, [])

  const stopLocalCapture = useCallback(() => {
    stopDraftPreview()
    stopLiveCapture()
  }, [stopDraftPreview, stopLiveCapture])

  const cropForPendingDevice = useCallback((deviceId: string | null): CameraCrop => {
    if (deviceId === null) {
      return DEFAULT_CAMERA_CROP
    }
    if (confirmedRef.current?.id === deviceId) {
      return liveCropRef.current
    }
    return cropForDevice(loadCameraSettings(), deviceId)
  }, [])

  const selectPendingDeviceId = useCallback(
    (deviceId: string | null) => {
      setPendingDeviceId(deviceId)
      setDraftCrop(cropForPendingDevice(deviceId))
    },
    [cropForPendingDevice],
  )

  const syncDraftFromLive = useCallback(() => {
    const confirmed = confirmedRef.current
    setDraftCrop(liveCropRef.current)
    setPendingDeviceId(
      resolvePendingDeviceForConfirmed(
        confirmed === null ? null : { kind: confirmed.kind, id: confirmed.id },
      ),
    )
  }, [])

  const discardMenuDraft = useCallback(() => {
    stopDraftPreview()
    syncDraftFromLive()
    setPreviewError(null)
  }, [stopDraftPreview, syncDraftFromLive])

  const setMenuOpen = useCallback(
    (open: boolean) => {
      if (!open) {
        discardMenuDraft()
        setIsMenuOpen(false)
        return
      }
      discardMenuDraft()
      setIsMenuOpen(true)
    },
    [discardMenuDraft],
  )

  const clearIceServerCache = useCallback(() => {
    iceServersRef.current = []
    iceServersFetchedAtRef.current = null
  }, [])

  const clearConfirmedInternal = useCallback(
    (announce: boolean) => {
      if (announce && confirmedRef.current !== null) {
        sendCamera({ kind: CameraMessageKind.ClearConfirmed })
      }
      setConfirmedSource(null)
      confirmedRef.current = null
      stopLocalCapture()
      setLiveCrop(DEFAULT_CAMERA_CROP)
      setDraftCrop(DEFAULT_CAMERA_CROP)
      setStreamStatus(CameraStreamStatus.NotStreaming)
      setPendingDeviceId(null)
      markPrivacyNoticeAccepted(false)
      setPreviewError(null)
      if (transmitPausedRef.current) {
        transmitPausedRef.current = false
        setTransmitPaused(false)
        if (announce) {
          sendCamera({ kind: CameraMessageKind.TransmitPaused, paused: false })
        }
      } else {
        setTransmitPaused(false)
      }
      transmitSegmentStartedAtRef.current = null
      clearIceServerCache()
      closePublisherPeer()
    },
    [
      clearIceServerCache,
      closePublisherPeer,
      markPrivacyNoticeAccepted,
      sendCamera,
      stopLocalCapture,
    ],
  )

  const setLocalTransmitPaused = useCallback(
    (paused: boolean) => {
      if (transmitPausedRef.current === paused) {
        return
      }
      setTransmitPaused(paused)
      transmitPausedRef.current = paused
      if (!paused) {
        transmitSegmentStartedAtRef.current = null
      }
      sendCamera({ kind: CameraMessageKind.TransmitPaused, paused })
    },
    [sendCamera],
  )

  const awakenTransmit = useCallback(() => {
    setLocalTransmitPaused(false)
  }, [setLocalTransmitPaused])

  const openExactDevice = useCallback(async (deviceId: string): Promise<MediaStream> => {
    beginCaptureSession()

    try {
      return await navigator.mediaDevices.getUserMedia(buildExactVideoConstraints(deviceId))
    } catch (error) {
      endCaptureSession()
      throw error
    }
  }, [])

  const refreshDevices = useCallback(
    async (options?: { requestPermission?: boolean }) => {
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
          if (pendingDeviceIdRef.current === null && confirmedRef.current === null) {
            selectPendingDeviceId(
              resolvePreferredCameraDeviceId(devices, loadCameraSettings().preferredDeviceId),
            )
          }
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          setPreviewError(cameraPermissionDeniedMessage)
        }
        if (requestPermission) {
          setLocalDevices([])
        }
      }
    },
    [selectPendingDeviceId],
  )

  useEffect(() => {
    if (menuPreviewSourceSize === null) {
      return
    }
    setDraftCrop((current) => clampCameraCrop(current, menuPreviewSourceSize))
  }, [menuPreviewSourceSize])

  const bindMatchSession = useCallback(
    (session: MatchCameraSessionBinding | null) => {
      setBinding(session)
      if (session === null || !session.matchActive || !session.playModeSynchronous) {
        setMenuOpen(false)
        setWatchingOpponent(false)
        watchingRef.current = false
        serverWatchingRef.current = false
        opponentWantsToWatchRef.current = false
        setOpponentWantsToWatch(false)
        setOpponentCameraAvailable(false)
        setOpponentTransmitPaused(false)
        updateWatchError(null)
        closeAllPeers()
        clearConfirmedInternal(false)
      }
    },
    [clearConfirmedInternal, closeAllPeers, setMenuOpen, updateWatchError],
  )

  const confirmPendingLocal = useCallback(async (): Promise<boolean> => {
    if (pendingDeviceId === null) {
      return false
    }

    if (!privacyNoticeAcceptedRef.current) {
      setPreviewError('Accept the camera privacy notice to start streaming')
      return false
    }

    setPreviewError(null)

    try {
      let stream: MediaStream | null = null
      const draft = draftPreviewStreamRef.current
      const draftDeviceId = draft?.getVideoTracks()[0]?.getSettings().deviceId
      if (draft !== null && draftDeviceId === pendingDeviceId) {
        draftPreviewStreamRef.current = null
        setDraftPreviewStream(null)
        stream = draft
      } else {
        stream = await openExactDevice(pendingDeviceId)
      }

      const track = stream.getVideoTracks()[0]
      if (track === undefined) {
        stopCapturedStream(stream)
        setPreviewError(cameraTrackUnavailableMessage)
        return false
      }

      const previousLive = liveStreamRef.current
      if (previousLive !== null && previousLive !== stream) {
        stopCapturedStream(previousLive)
      }
      liveStreamRef.current = stream
      setLiveStream(stream)
      const nextCrop = clampCameraCrop(draftCrop, menuPreviewSourceSizeRef.current)
      setLiveCrop(nextCrop)
      persistCameraCrop(pendingDeviceId, nextCrop)

      track.addEventListener('ended', () => {
        setPreviewError(cameraUnavailableMessage)
        setLocalDevices((current) =>
          current.map((device) =>
            device.deviceId === pendingDeviceId
              ? { ...device, status: CameraDeviceStatus.Unavailable }
              : device,
          ),
        )
        clearConfirmedInternal(true)
      })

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
      return true
    } catch (error) {
      if (isExactDeviceFailure(error)) {
        setPreviewError(cameraUnavailableMessage)
        setLocalDevices((current) =>
          current.map((device) =>
            device.deviceId === pendingDeviceId
              ? { ...device, status: CameraDeviceStatus.Unavailable }
              : device,
          ),
        )
        return false
      }

      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setPreviewError(cameraPermissionDeniedMessage)
        return false
      }

      setPreviewError(error instanceof Error ? error.message : 'Unable to open camera')
      return false
    }
  }, [
    clearConfirmedInternal,
    draftCrop,
    openExactDevice,
    pendingDeviceId,
    refreshDevices,
    sendCamera,
  ])

  const applyCameraDraft = useCallback(async () => {
    if (pendingDeviceId === null) {
      return
    }

    if (confirmedSource !== null && pendingDeviceId === confirmedSource.id) {
      const nextCrop = clampCameraCrop(draftCrop, menuPreviewSourceSizeRef.current)
      setLiveCrop(nextCrop)
      persistCameraCrop(pendingDeviceId, nextCrop)
      stopDraftPreview()
      return
    }

    await confirmPendingLocal()
  }, [confirmPendingLocal, confirmedSource, draftCrop, pendingDeviceId, stopDraftPreview])

  const clearConfirmed = useCallback(() => {
    clearConfirmedInternal(true)
  }, [clearConfirmedInternal])

  const ensureIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    const matchId = bindingRef.current?.matchId
    if (matchId === undefined) {
      throw new Error('Match is not bound for TURN credentials')
    }
    const now = Date.now()
    if (
      iceServersRef.current.length > 0 &&
      shouldReuseIceServerCache(iceServersFetchedAtRef.current, now)
    ) {
      return iceServersRef.current
    }
    const response = await fetchTurnCredentials(matchId)
    if (response.iceServers.length === 0) {
      throw new Error('TURN returned no ICE servers')
    }
    iceServersRef.current = response.iceServers
    iceServersFetchedAtRef.current = now
    return response.iceServers
  }, [])

  const publishPeerStatus = useCallback((connection: RTCPeerConnection, note?: string) => {
    logCameraWebRtc('peer-state', {
      status: formatPeerConnectionStatus(connection),
      note,
    })
  }, [])

  const adoptOpponentRemoteStream = useCallback(
    (connection: RTCPeerConnection, reason: string): boolean => {
      if (viewerPcRef.current !== connection) {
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
      updateWatchError(null)
      return true
    },
    [updateWatchError],
  )

  const wirePeerConnection = useCallback(
    (leg: PeerLeg, connection: RTCPeerConnection, remoteUserId: string, watcherUserId: string) => {
      publishPeerStatus(connection, `${leg}-wired`)

      connection.onicecandidate = (event) => {
        if (
          !shouldSignalIceCandidate(event.candidate, {
            relayOnly: opponentRelayOnlyRef.current,
          })
        ) {
          logCameraWebRtc('ice-drop', {
            leg,
            type: event.candidate?.type ?? null,
            relayOnly: opponentRelayOnlyRef.current,
          })
          return
        }
        if (event.candidate === null) {
          logCameraWebRtc('ice-complete', { leg })
          return
        }
        sendCamera({
          kind: CameraMessageKind.WebrtcIce,
          targetUserId: remoteUserId,
          watcherUserId,
          candidate: event.candidate.toJSON(),
        })
      }

      if (leg === PeerLeg.Viewer) {
        connection.ontrack = (event) => {
          const [stream] = event.streams
          logCameraWebRtc('ontrack', {
            muted: event.track.muted,
            readyState: event.track.readyState,
            streams: event.streams.length,
          })
          setOpponentRemoteStream(stream ?? new MediaStream([event.track]))
          updateWatchError(null)
        }

        connection.onconnectionstatechange = () => {
          publishPeerStatus(connection)
          const state = connection.connectionState
          if (state === 'connected') {
            adoptOpponentRemoteStream(connection, 'pc-connected')
          }
          if (state === 'disconnected') {
            setOpponentRemoteStream(null)
            updateWatchError(CameraWatchErrorKind.ConnectionInterrupted)
            if (!viewerIceRestartAttemptedRef.current) {
              viewerIceRestartAttemptedRef.current = true
              try {
                connection.restartIce()
              } catch {
                // Older browsers may lack restartIce.
              }
            }
            return
          }
          if (state === 'failed') {
            logCameraWebRtc('viewer-peer-failed', { remoteUserId })
            updateWatchError(CameraWatchErrorKind.ConnectionFailed)
            serverWatchingRef.current = false
            closeViewerPeerRef.current()
          }
        }

        connection.oniceconnectionstatechange = () => {
          publishPeerStatus(connection)
          if (
            connection.iceConnectionState === 'connected' ||
            connection.iceConnectionState === 'completed'
          ) {
            viewerIceRestartAttemptedRef.current = false
            adoptOpponentRemoteStream(connection, 'ice-connected')
          }
          if (connection.iceConnectionState === 'failed') {
            setOpponentRemoteStream(null)
            updateWatchError(CameraWatchErrorKind.RelayFailed)
            if (!viewerIceRestartAttemptedRef.current) {
              viewerIceRestartAttemptedRef.current = true
              try {
                connection.restartIce()
                return
              } catch {
                // Fall through to teardown.
              }
            }
            closeViewerPeerRef.current()
          }
        }

        connection.onsignalingstatechange = () => {
          publishPeerStatus(connection)
          if (connection.signalingState === 'stable') {
            adoptOpponentRemoteStream(connection, 'signaling-stable')
          }
        }

        void (async () => {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 2500)
          })
          if (viewerPcRef.current !== connection) {
            return
          }
          const adopted = adoptOpponentRemoteStream(connection, 'post-connect-poll')
          if (adopted) {
            return
          }
          const pair = await describeSelectedCandidatePair(connection)
          publishPeerStatus(
            connection,
            pair === null
              ? 'no-selected-pair-yet'
              : `${pair} · connected but no remote video track`,
          )
        })()
      } else {
        connection.onconnectionstatechange = () => {
          publishPeerStatus(connection)
          if (connection.connectionState === 'failed') {
            logCameraWebRtc('publisher-peer-failed', { remoteUserId })
            closePublisherPeerRef.current()
          }
        }
        connection.oniceconnectionstatechange = () => {
          publishPeerStatus(connection)
        }
        connection.onsignalingstatechange = () => {
          publishPeerStatus(connection)
        }
      }
    },
    [adoptOpponentRemoteStream, publishPeerStatus, sendCamera, updateWatchError],
  )

  const startWatchingAsViewer = useCallback(async () => {
    const session = bindingRef.current
    if (session === null || session.opponentUserId === null) {
      return
    }

    const watcherUserId = session.currentUserId
    closeViewerPeer()
    updateWatchError(null)
    try {
      const iceServers = await ensureIceServers()
      const relax = shouldRelaxOpponentIce(iceServers)
      opponentRelayOnlyRef.current = !relax
      logCameraWebRtc('viewer-start', {
        ice: summarizeIceServers(iceServers),
        relayOnly: opponentRelayOnlyRef.current,
        opponentUserId: session.opponentUserId,
      })
      const connection = createPeerConnection(iceServers)
      viewerPcRef.current = connection
      wirePeerConnection(PeerLeg.Viewer, connection, session.opponentUserId, watcherUserId)
      // Viewer receives only — still need a transceiver so offer/answer works.
      connection.addTransceiver('video', { direction: 'recvonly' })
      const offer = await connection.createOffer()
      await connection.setLocalDescription(offer)
      publishPeerStatus(connection, 'offer-sent')
      sendCamera({
        kind: CameraMessageKind.WebrtcOffer,
        targetUserId: session.opponentUserId,
        watcherUserId,
        sdp: offer.sdp ?? '',
      })
      window.setTimeout(() => {
        if (viewerPcRef.current !== connection) {
          return
        }
        if (connection.signalingState === 'have-local-offer') {
          const stuck = 'still have-local-offer after 3s — publisher never answered'
          publishPeerStatus(connection, stuck)
          logCameraWebRtc('answer-timeout', { status: formatPeerConnectionStatus(connection) })
          updateWatchError(CameraWatchErrorKind.TimedOut)
          serverWatchingRef.current = false
          sendCamera({ kind: CameraMessageKind.WatchStop })
          closeViewerPeer()
        }
      }, 3000)
    } catch (error) {
      logCameraWebRtc('viewer-start-failed', {
        message: error instanceof Error ? error.message : String(error),
      })
      updateWatchError(cameraWatchErrorFromStartFailure(error))
      serverWatchingRef.current = false
      closeViewerPeer()
    }
  }, [
    closeViewerPeer,
    ensureIceServers,
    publishPeerStatus,
    sendCamera,
    updateWatchError,
    wirePeerConnection,
  ])

  const setWatchingOpponentPreference = useCallback(
    (watching: boolean) => {
      setWatchingOpponent(watching)
      watchingRef.current = watching
      updateWatchError(null)
      if (watching) {
        serverWatchingRef.current = true
        sendCamera({ kind: CameraMessageKind.WatchStart })
        void startWatchingAsViewer()
      } else {
        serverWatchingRef.current = false
        sendCamera({ kind: CameraMessageKind.WatchStop })
        closeViewerPeer()
      }
    },
    [closeViewerPeer, sendCamera, updateWatchError, startWatchingAsViewer],
  )

  const refreshOpponentCameraConnection = useCallback(() => {
    if (!watchingRef.current) {
      return
    }

    updateWatchError(null)
    setOpponentRemoteStream(null)
    clearIceServerCache()
    serverWatchingRef.current = true
    sendCamera({ kind: CameraMessageKind.WatchStart })
    void startWatchingAsViewer()
  }, [clearIceServerCache, sendCamera, updateWatchError, startWatchingAsViewer])

  startWatchingAsViewerRef.current = startWatchingAsViewer
  closeViewerPeerRef.current = closeViewerPeer
  closePublisherPeerRef.current = closePublisherPeer

  // Open a menu-only draft preview when the pending local device differs from live.
  useEffect(() => {
    if (!isMenuOpen || pendingDeviceId === null) {
      return undefined
    }

    if (confirmedSource !== null && confirmedSource.id === pendingDeviceId) {
      stopDraftPreview()
      return undefined
    }

    let cancelled = false
    const open = async (): Promise<void> => {
      try {
        const stream = await openExactDevice(pendingDeviceId)
        if (cancelled) {
          stopCapturedStream(stream)
          return
        }
        stopDraftPreview()
        draftPreviewStreamRef.current = stream
        setDraftPreviewStream(stream)
        setPreviewError(null)
        await refreshDevices()
      } catch (error) {
        if (cancelled) {
          return
        }
        if (isExactDeviceFailure(error)) {
          setPreviewError(cameraUnavailableMessage)
          return
        }
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          setPreviewError(cameraPermissionDeniedMessage)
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
    isMenuOpen,
    openExactDevice,
    pendingDeviceId,
    refreshDevices,
    stopDraftPreview,
  ])

  // Resume transmit pause when a new local turn begins.
  useEffect(() => {
    const isLocalTurn = binding?.isLocalTurn ?? false
    const wasLocalTurn = prevLocalTurnRef.current
    prevLocalTurnRef.current = isLocalTurn
    if (!wasLocalTurn && isLocalTurn) {
      setLocalTransmitPaused(false)
    }
  }, [binding?.isLocalTurn, setLocalTransmitPaused])

  // Track continuous transmit and pause after the inactivity window.
  // Ignore croppedTrack object churn so a brief null does not reset the segment.
  useEffect(() => {
    const baseShouldSend = resolveShouldSendOutboundVideo({
      hasConfirmedCamera: confirmedSource !== null,
      opponentWatching: opponentWantsToWatch,
      isLocalTurn: binding?.isLocalTurn ?? false,
      hasCroppedTrack: true,
    })
    const transition = resolveTransmitPauseTransition({
      baseShouldSend,
      transmitPaused,
      segmentStartedAt: transmitSegmentStartedAtRef.current,
      now: Date.now(),
    })
    transmitSegmentStartedAtRef.current = transition.segmentStartedAt
    if (transition.transmitPaused && !transmitPaused) {
      setLocalTransmitPaused(true)
      return undefined
    }
    if (transition.timeoutMs === null) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      setLocalTransmitPaused(true)
    }, transition.timeoutMs)
    return () => {
      window.clearTimeout(timer)
    }
  }, [
    binding?.isLocalTurn,
    confirmedSource,
    opponentWantsToWatch,
    setLocalTransmitPaused,
    transmitPaused,
  ])

  // Pause outbound track when not our turn, opponent is not watching, or transmit paused.
  useEffect(() => {
    const connection = publisherPcRef.current
    const hasConfirmed = confirmedSource !== null
    const shouldSend = resolveShouldSendOutboundVideoWithPause({
      hasConfirmedCamera: hasConfirmed,
      opponentWatching: opponentWantsToWatch,
      isLocalTurn: binding?.isLocalTurn ?? false,
      hasCroppedTrack: croppedTrack !== null,
      transmitPaused,
    })

    if (hasConfirmed && opponentWantsToWatch) {
      setStreamStatus(
        shouldSend ? CameraStreamStatus.StreamingLive : CameraStreamStatus.ConnectedPaused,
      )
    } else if (hasConfirmed) {
      setStreamStatus(CameraStreamStatus.NotStreaming)
    }

    if (connection === null || !hasConfirmed) {
      return
    }

    void syncPublisherOutbound(connection)
  }, [
    binding?.isLocalTurn,
    confirmedSource,
    croppedTrack,
    opponentWantsToWatch,
    syncPublisherOutbound,
    transmitPaused,
  ])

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
          const currentUserId = bindingRef.current?.currentUserId
          const opponentUserId = bindingRef.current?.opponentUserId
          const opponentEntry =
            opponentUserId !== null && opponentUserId !== undefined
              ? incoming.cameras.find((entry) => entry.userId === opponentUserId)
              : undefined
          setOpponentCameraAvailable(opponentEntry !== undefined)
          const opponentWatching = resolveOpponentWatchingFromPresence(
            opponentEntry,
            opponentWantsToWatchRef.current,
          )
          opponentWantsToWatchRef.current = opponentWatching
          setOpponentWantsToWatch(opponentWatching)
          // Do not clear local watching from Presence — it races WatchStart
          // (presence can still say viewerWatching=false while the offer is in flight)
          // and tears down the peer connection. WatchStop / CameraEnded own teardown.

          // After a reconnect the server may have cleared our announcement while
          // local capture/watch intent is still live — restore server state.
          const confirmed = confirmedRef.current
          const iAmListed =
            currentUserId !== undefined &&
            incoming.cameras.some((entry) => entry.userId === currentUserId)
          if (confirmed !== null && !iAmListed) {
            sendCamera({
              kind: CameraMessageKind.AnnounceConfirmed,
              cameraId: confirmed.id,
            })
          }
          if (
            watchingRef.current &&
            opponentEntry !== undefined &&
            !serverWatchingRef.current &&
            watchErrorRef.current === null
          ) {
            serverWatchingRef.current = true
            sendCamera({ kind: CameraMessageKind.WatchStart })
            void startWatchingAsViewerRef.current()
          }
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
            closePublisherPeer()
            if (confirmedRef.current !== null) {
              setStreamStatus(CameraStreamStatus.NotStreaming)
            }
          }
          break
        case CameraMessageKind.TransmitPaused:
          if (incoming.fromUserId === bindingRef.current?.opponentUserId) {
            setOpponentTransmitPaused(incoming.paused)
          }
          break
        case CameraMessageKind.WebrtcOffer: {
          if (incoming.fromUserId !== bindingRef.current?.opponentUserId) {
            break
          }
          const watcherUserId = incoming.watcherUserId
          const iceServers = await ensureIceServers()
          if (!opponentWantsToWatchRef.current || confirmedRef.current === null) {
            closePublisherPeer()
            break
          }
          const relax = shouldRelaxOpponentIce(iceServers)
          opponentRelayOnlyRef.current = !relax
          logCameraWebRtc('offer-in', {
            fromUserId: incoming.fromUserId,
            watcherUserId,
            ice: summarizeIceServers(iceServers),
            relayOnly: opponentRelayOnlyRef.current,
            hasCroppedTrack: croppedTrackRef.current !== null,
            opponentWatching: opponentWantsToWatchRef.current,
            isLocalTurn: bindingRef.current?.isLocalTurn ?? false,
            confirmed: confirmedRef.current?.kind ?? null,
          })
          let connection = publisherPcRef.current
          if (connection === null) {
            connection = createPeerConnection(iceServers)
            publisherPcRef.current = connection
            wirePeerConnection(PeerLeg.Publisher, connection, incoming.fromUserId, watcherUserId)
          }
          await connection.setRemoteDescription({ type: 'offer', sdp: incoming.sdp })
          if (!opponentWantsToWatchRef.current || confirmedRef.current === null) {
            closePublisherPeer()
            break
          }
          await flushIce(PeerLeg.Publisher, connection)

          if (confirmedRef.current !== null && opponentWantsToWatchRef.current) {
            const wantsSend = resolveShouldSendOutboundVideoWithPause({
              hasConfirmedCamera: true,
              opponentWatching: true,
              isLocalTurn: bindingRef.current?.isLocalTurn ?? false,
              hasCroppedTrack: true,
              transmitPaused: transmitPausedRef.current,
            })
            if (wantsSend) {
              await waitForTrack(() => croppedTrackRef.current, CROPPED_TRACK_WAIT_MS)
            }
            if (!opponentWantsToWatchRef.current || confirmedRef.current === null) {
              closePublisherPeer()
              break
            }
            logCameraWebRtc('publisher-attach', {
              shouldSend: resolveShouldSendOutboundVideoWithPause(readOutboundGate()),
              trackId: croppedTrackRef.current?.id ?? null,
            })
          }
          await syncPublisherOutbound(connection)
          if (publisherPcRef.current !== connection) {
            break
          }
          const answer = await connection.createAnswer()
          await connection.setLocalDescription(answer)
          const outbound = findOutboundVideoSender(connection)
          if (outbound !== undefined) {
            await applySenderBitrateCap(outbound)
          }
          publishPeerStatus(connection, 'answer-sent')
          sendCamera({
            kind: CameraMessageKind.WebrtcAnswer,
            targetUserId: incoming.fromUserId,
            targetRole: incoming.fromRole,
            watcherUserId,
            sdp: answer.sdp ?? '',
          })
          break
        }
        case CameraMessageKind.WebrtcAnswer: {
          if (incoming.fromUserId !== bindingRef.current?.opponentUserId) {
            break
          }
          if (incoming.watcherUserId !== bindingRef.current?.currentUserId) {
            break
          }
          const connection = viewerPcRef.current
          logCameraWebRtc('answer-in', {
            fromRole: incoming.fromRole,
            hasPc: connection !== null,
          })
          if (connection !== null) {
            await connection.setRemoteDescription({ type: 'answer', sdp: incoming.sdp })
            await flushIce(PeerLeg.Viewer, connection)
            publishPeerStatus(connection, 'answer-applied')
            adoptOpponentRemoteStream(connection, 'answer-applied')
          }
          break
        }
        case CameraMessageKind.WebrtcIce: {
          if (incoming.fromUserId !== bindingRef.current?.opponentUserId) {
            break
          }
          const candidate =
            typeof incoming.candidate === 'string'
              ? { candidate: incoming.candidate }
              : incoming.candidate
          const me = bindingRef.current?.currentUserId
          const leg =
            incoming.watcherUserId === me
              ? PeerLeg.Viewer
              : incoming.watcherUserId === bindingRef.current?.opponentUserId
                ? PeerLeg.Publisher
                : null
          if (leg === null) {
            break
          }
          await queueIce(leg, candidate)
          break
        }
        case CameraMessageKind.CameraEnded:
          if (
            incoming.userId === undefined ||
            incoming.userId === bindingRef.current?.currentUserId
          ) {
            clearConfirmedInternal(false)
            closeAllPeers()
            setWatchingOpponent(false)
            watchingRef.current = false
            serverWatchingRef.current = false
            opponentWantsToWatchRef.current = false
            setOpponentWantsToWatch(false)
            setOpponentCameraAvailable(false)
            if (incoming.reason === CameraEndReason.StreamLimit) {
              setPreviewError(cameraPublisherStreamLimitMessage)
            }
          } else if (incoming.userId === bindingRef.current?.opponentUserId) {
            setOpponentCameraAvailable(false)
            setOpponentTransmitPaused(false)
            setOpponentRemoteStream(null)
            serverWatchingRef.current = false
            if (watchingRef.current) {
              updateWatchError(cameraWatchErrorFromEndReason(incoming.reason))
            }
            closeViewerPeer()
            closePublisherPeer()
          }
          break
        case CameraMessageKind.TurnCredentials:
          if (incoming.iceServers.length > 0) {
            iceServersRef.current = incoming.iceServers
            iceServersFetchedAtRef.current = Date.now()
          }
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
        }
      }
    })()
  }, [
    binding,
    clearConfirmedInternal,
    adoptOpponentRemoteStream,
    closeAllPeers,
    closePublisherPeer,
    closeViewerPeer,
    ensureIceServers,
    flushIce,
    publishPeerStatus,
    queueIce,
    readOutboundGate,
    sendCamera,
    updateWatchError,
    syncPublisherOutbound,
    wirePeerConnection,
  ])

  // Stop everything when the tab that owns the local camera goes away.
  useEffect(() => {
    const onPageHide = (): void => {
      if (confirmedRef.current !== null) {
        sendCamera({ kind: CameraMessageKind.ClearConfirmed })
        stopCapturedStream(liveStreamRef.current)
        stopCapturedStream(draftPreviewStreamRef.current)
        liveStreamRef.current = null
        draftPreviewStreamRef.current = null
      }
      if (watchingRef.current) {
        sendCamera({ kind: CameraMessageKind.WatchStop })
        watchingRef.current = false
        setWatchingOpponent(false)
      }
      serverWatchingRef.current = false
      clearIceServerCache()
      closeAllPeers()
    }

    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [clearIceServerCache, closeAllPeers, sendCamera])

  // Match socket drop clears server-side camera/watch state. Tear down peers so
  // video cannot keep flowing while limits/consent are gone; Presence re-syncs.
  useEffect(() => {
    if (binding === null || binding.matchSocketConnected) {
      return
    }
    serverWatchingRef.current = false
    clearIceServerCache()
    void syncPublisherOutbound(null)
    closeAllPeers()
    if (watchingRef.current) {
      setOpponentRemoteStream(null)
      updateWatchError(CameraWatchErrorKind.MatchSocketLost)
    }
  }, [binding, clearIceServerCache, closeAllPeers, updateWatchError, syncPublisherOutbound])

  const value = useMemo(
    () => ({
      available,
      menuOpen: isMenuOpen,
      setMenuOpen,
      localDevices,
      pendingDeviceId,
      setPendingDeviceId: selectPendingDeviceId,
      confirmedSource,
      confirmPendingLocal,
      applyCameraDraft,
      clearConfirmed,
      transmitPaused,
      awakenTransmit,
      opponentTransmitPaused,
      livePreviewStream,
      draftDirty,
      zoom: draftCrop.zoom,
      setZoom: (zoom: number) => {
        setDraftCrop((current) =>
          clampCameraCrop(
            { ...current, zoom: clampCameraZoom(zoom) },
            menuPreviewSourceSizeRef.current,
          ),
        )
      },
      crop: draftCrop,
      setCrop: (crop: CameraCrop) => {
        setDraftCrop(clampCameraCrop(crop, menuPreviewSourceSizeRef.current))
      },
      previewSourceSize: menuPreviewSourceSize,
      streamStatus,
      isTransmitting,
      canvasRef,
      previewStream,
      croppedTrack,
      previewError,
      watchError,
      refreshOpponentCameraConnection,
      privacyNoticeAccepted,
      setPrivacyNoticeAccepted: markPrivacyNoticeAccepted,
      refreshDevices,
      opponentCameraAvailable,
      watchingOpponent,
      setWatchingOpponent: setWatchingOpponentPreference,
      opponentRemoteStream,
      bindMatchSession,
    }),
    [
      available,
      isMenuOpen,
      setMenuOpen,
      localDevices,
      pendingDeviceId,
      selectPendingDeviceId,
      confirmedSource,
      confirmPendingLocal,
      applyCameraDraft,
      clearConfirmed,
      transmitPaused,
      awakenTransmit,
      opponentTransmitPaused,
      livePreviewStream,
      draftDirty,
      draftCrop,
      menuPreviewSourceSize,
      streamStatus,
      isTransmitting,
      canvasRef,
      previewStream,
      croppedTrack,
      previewError,
      watchError,
      refreshOpponentCameraConnection,
      privacyNoticeAccepted,
      markPrivacyNoticeAccepted,
      refreshDevices,
      opponentCameraAvailable,
      watchingOpponent,
      setWatchingOpponentPreference,
      opponentRemoteStream,
      bindMatchSession,
    ],
  )

  return <MatchCameraContext.Provider value={value}>{children}</MatchCameraContext.Provider>
}
