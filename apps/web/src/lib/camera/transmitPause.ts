import { resolveShouldSendOutboundVideo } from './resolveOutboundVideo'
import type { OutboundVideoGate } from './resolveOutboundVideo'
import { CAMERA_TRANSMIT_PAUSE_MS } from './cameraSessionLimits'

export interface TransmitPauseGate extends OutboundVideoGate {
  transmitPaused: boolean
}

/** Outbound send gate including the 2-minute transmit pause. */
export const resolveShouldSendOutboundVideoWithPause = (gate: TransmitPauseGate): boolean =>
  resolveShouldSendOutboundVideo(gate) && !gate.transmitPaused

/**
 * After continuous eligible transmit reaches the pause window, freeze until awaken
 * or a new local turn. Time only accumulates while the base send gate is true.
 */
export const resolveTransmitPauseTransition = (input: {
  baseShouldSend: boolean
  transmitPaused: boolean
  segmentStartedAt: number | null
  now: number
  pauseAfterMs?: number
}): { transmitPaused: boolean; segmentStartedAt: number | null; timeoutMs: number | null } => {
  const pauseAfterMs = input.pauseAfterMs ?? CAMERA_TRANSMIT_PAUSE_MS

  if (input.transmitPaused) {
    return {
      transmitPaused: true,
      segmentStartedAt: null,
      timeoutMs: null,
    }
  }

  if (!input.baseShouldSend) {
    return {
      transmitPaused: false,
      segmentStartedAt: null,
      timeoutMs: null,
    }
  }

  const startedAt = input.segmentStartedAt ?? input.now
  const elapsed = input.now - startedAt
  if (elapsed >= pauseAfterMs) {
    return {
      transmitPaused: true,
      segmentStartedAt: null,
      timeoutMs: null,
    }
  }

  return {
    transmitPaused: false,
    segmentStartedAt: startedAt,
    timeoutMs: pauseAfterMs - elapsed,
  }
}
