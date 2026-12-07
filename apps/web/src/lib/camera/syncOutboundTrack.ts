import { resolveShouldSendOutboundVideoWithPause } from './transmitPause'
import type { TransmitPauseGate } from './transmitPause'
import { replaceOutboundVideoTrack } from './webrtcPeers'

type OutboundGate = TransmitPauseGate & { track: MediaStreamTrack | null }

/**
 * Serializes publisher `replaceTrack` calls and always evaluates the latest gate
 * so a late await cannot re-attach after WatchStop / turn change.
 */
export const createOutboundTrackSync = (): {
  sync: (
    connection: RTCPeerConnection | null,
    readGate: () => OutboundGate,
    isCurrent: (connection: RTCPeerConnection) => boolean,
  ) => Promise<void>
} => {
  let queue: Promise<void> = Promise.resolve()

  const sync = (
    connection: RTCPeerConnection | null,
    readGate: () => OutboundGate,
    isCurrent: (connection: RTCPeerConnection) => boolean,
  ): Promise<void> => {
    const run = async (): Promise<void> => {
      try {
        await queue
      } catch {
        // Prior attach failed — keep draining.
      }

      if (connection === null || !isCurrent(connection)) {
        return
      }
      const gate = readGate()
      const shouldSend = resolveShouldSendOutboundVideoWithPause(gate)
      await replaceOutboundVideoTrack(connection, shouldSend ? gate.track : null)
    }

    queue = run()
    return queue
  }

  return { sync }
}
