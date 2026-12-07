export interface OutboundVideoGate {
  hasConfirmedCamera: boolean
  opponentWatching: boolean
  isLocalTurn: boolean
  hasCroppedTrack: boolean
}

/** True when the cropped track should be attached to the opponent peer connection. */
export const resolveShouldSendOutboundVideo = (gate: OutboundVideoGate): boolean =>
  gate.hasConfirmedCamera && gate.opponentWatching && gate.isLocalTurn && gate.hasCroppedTrack
