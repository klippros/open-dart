/** DEV-facing WebRTC diagnostics — never log TURN usernames/credentials. */

export const cameraWebRtcDebugEnabled = import.meta.env.DEV

export const summarizeIceServers = (iceServers: RTCIceServer[]): string => {
  let stun = 0
  let turn = 0
  for (const server of iceServers) {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls]
    for (const url of urls) {
      if (typeof url !== 'string') {
        continue
      }
      if (url.startsWith('turns:') || url.startsWith('turn:')) {
        turn += 1
      } else if (url.startsWith('stun:')) {
        stun += 1
      }
    }
  }
  return `stun=${stun} turn=${turn} entries=${iceServers.length}`
}

export const iceServersIncludeTurn = (iceServers: RTCIceServer[]): boolean =>
  iceServers.some((server) => {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls]
    return urls.some(
      (url) => typeof url === 'string' && (url.startsWith('turn:') || url.startsWith('turns:')),
    )
  })

export const formatPeerConnectionStatus = (connection: RTCPeerConnection): string =>
  `sig=${connection.signalingState} ice=${connection.iceConnectionState} pc=${connection.connectionState} gather=${connection.iceGatheringState}`

export const logCameraWebRtc = (event: string, detail?: Record<string, unknown>): void => {
  if (!cameraWebRtcDebugEnabled) {
    return
  }
  if (detail === undefined) {
    console.info(`[camera-webrtc] ${event}`)
    return
  }
  console.info(`[camera-webrtc] ${event}`, detail)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readStringField = (value: Record<string, unknown>, key: string): string | null => {
  const field = value[key]
  return typeof field === 'string' ? field : null
}

export const describeSelectedCandidatePair = async (
  connection: RTCPeerConnection,
): Promise<string | null> => {
  try {
    const stats = await connection.getStats()
    let selectedPairId: string | null = null
    const pairs = new Map<string, Record<string, unknown>>()
    const candidates = new Map<string, Record<string, unknown>>()

    stats.forEach((report) => {
      if (!isRecord(report)) {
        return
      }
      const type = readStringField(report, 'type')
      const id = readStringField(report, 'id')
      if (id === null) {
        return
      }

      if (type === 'transport') {
        const pairId = readStringField(report, 'selectedCandidatePairId')
        if (pairId !== null) {
          selectedPairId = pairId
        }
      }
      if (type === 'candidate-pair') {
        pairs.set(id, report)
        if (report.selected === true) {
          selectedPairId = id
        }
      }
      if (type === 'local-candidate' || type === 'remote-candidate') {
        candidates.set(id, report)
      }
    })

    if (selectedPairId === null) {
      return null
    }

    const pair = pairs.get(selectedPairId)
    if (pair === undefined) {
      return null
    }

    const localId = readStringField(pair, 'localCandidateId')
    const remoteId = readStringField(pair, 'remoteCandidateId')
    const local = localId === null ? undefined : candidates.get(localId)
    const remote = remoteId === null ? undefined : candidates.get(remoteId)
    const localType = local === undefined ? '?' : (readStringField(local, 'candidateType') ?? '?')
    const remoteType =
      remote === undefined ? '?' : (readStringField(remote, 'candidateType') ?? '?')
    const pairState = readStringField(pair, 'state') ?? '?'
    return `pair ${pairState} local=${localType} remote=${remoteType}`
  } catch {
    return null
  }
}
