import { CAMERA_MAX_BITRATE_BPS, CAMERA_OUTPUT_FPS } from './cropSquare'
import { iceServersIncludeTurn } from './webrtcDebug'

const STUN_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }]

/**
 * Only fall back to host/srflx when TURN is missing. With Cloudflare TURN present,
 * stay relay-only even in local DEV: Cloudflare denies CreatePermission for private
 * LAN addresses, and phone host candidates are often unusable mDNS (.local).
 */
export const shouldRelaxOpponentIce = (
  iceServers: RTCIceServer[],
  options?: { relaxOpponentIce?: boolean; isDev?: boolean },
): boolean => {
  if (options?.relaxOpponentIce !== undefined) {
    return options.relaxOpponentIce
  }
  const isDev = options?.isDev ?? import.meta.env.DEV
  return isDev && !iceServersIncludeTurn(iceServers)
}

/** Opponent camera path: Cloudflare TURN only (unless DEV relaxes without TURN). */
export const createPeerConnection = (
  iceServers: RTCIceServer[],
  options?: { relaxOpponentIce?: boolean },
): RTCPeerConnection => {
  const relaxOpponentIce = shouldRelaxOpponentIce(iceServers, options)

  return new RTCPeerConnection({
    iceServers: relaxOpponentIce ? [...STUN_SERVERS, ...iceServers] : iceServers,
    iceTransportPolicy: relaxOpponentIce ? 'all' : 'relay',
  })
}

export const shouldSignalIceCandidateForPolicy = (
  candidate: RTCIceCandidate | null,
  relayOnly: boolean,
): boolean => {
  if (candidate === null) {
    return true
  }

  if (!relayOnly) {
    return true
  }

  return candidate.type === 'relay'
}

/**
 * Drop non-relay candidates before they leave the device on the opponent path.
 * Production and local-with-TURN stay relay-only; local-without-TURN signals all.
 */
export const shouldSignalIceCandidate = (
  candidate: RTCIceCandidate | null,
  options?: { relayOnly?: boolean },
): boolean => {
  const relayOnly = options?.relayOnly ?? !import.meta.env.DEV
  return shouldSignalIceCandidateForPolicy(candidate, relayOnly)
}

/**
 * Best-effort encoder ceiling. Must not throw — browsers reject setParameters when
 * encodings are still empty (pre-answer) or when inventing a new encodings array.
 * "parameters are not valid" here used to abort createAnswer and leave viewers
 * stuck on have-local-offer.
 */
export const applySenderBitrateCap = async (sender: RTCRtpSender): Promise<void> => {
  try {
    const parameters = sender.getParameters()
    if (parameters.encodings.length === 0) {
      return
    }

    let changed = false
    for (const encoding of parameters.encodings) {
      if (encoding.maxBitrate !== CAMERA_MAX_BITRATE_BPS) {
        encoding.maxBitrate = CAMERA_MAX_BITRATE_BPS
        changed = true
      }
      if (encoding.maxFramerate !== CAMERA_OUTPUT_FPS) {
        encoding.maxFramerate = CAMERA_OUTPUT_FPS
        changed = true
      }
    }

    if (changed) {
      await sender.setParameters(parameters)
    }
  } catch {
    // Bitrate capping is optional; never block offer/answer/replaceTrack.
  }
}

/**
 * Prefer an existing video sender/transceiver — including ones with a null track
 * created by a remote recvonly offer. Matching only `sender.track?.kind === 'video'`
 * misses those and causes addTrack() to open a second m-line (black viewer).
 */
export const findOutboundVideoSender = (
  connection: RTCPeerConnection,
): RTCRtpSender | undefined => {
  const withTrack = connection.getSenders().find((entry) => entry.track?.kind === 'video')
  if (withTrack !== undefined) {
    return withTrack
  }

  const transceiver = connection.getTransceivers().find((entry) => {
    if (entry.sender.track?.kind === 'video' || entry.receiver.track?.kind === 'video') {
      return true
    }

    return (
      entry.direction === 'sendonly' ||
      entry.direction === 'sendrecv' ||
      entry.direction === 'inactive'
    )
  })

  return transceiver?.sender
}

export const replaceOutboundVideoTrack = async (
  connection: RTCPeerConnection,
  track: MediaStreamTrack | null,
): Promise<void> => {
  const sender = findOutboundVideoSender(connection)

  if (sender !== undefined) {
    const transceiver = connection.getTransceivers().find((entry) => entry.sender === sender)
    // Only set direction while answering. Flipping sendonly↔inactive after the
    // PC is stable requires renegotiation; doing it live blacks out the viewer.
    // Pause/resume after connect is replaceTrack only.
    if (
      transceiver !== undefined &&
      transceiver.direction !== 'stopped' &&
      connection.signalingState === 'have-remote-offer'
    ) {
      transceiver.direction = 'sendonly'
    }
    await sender.replaceTrack(track)
    if (track !== null) {
      await applySenderBitrateCap(sender)
    }
    return
  }

  if (track !== null) {
    const next = connection.addTrack(track)
    await applySenderBitrateCap(next)
  }
}

/** Pull video from receivers when ontrack was missed (common after late handler wiring). */
export const collectRemoteVideoStream = (connection: RTCPeerConnection): MediaStream | null => {
  const tracks = connection
    .getReceivers()
    .map((receiver) => receiver.track)
    .filter((track): track is MediaStreamTrack => track !== null && track.kind === 'video')

  if (tracks.length === 0) {
    return null
  }

  return new MediaStream(tracks)
}
