/** Must stay aligned with match-server TURN_CREDENTIAL_TTL_SECONDS. */
export const TURN_CREDENTIAL_TTL_MS = 15 * 60 * 1000

/** Remint before Cloudflare expires the ephemeral ICE credentials. */
export const TURN_CREDENTIAL_REFRESH_MS = TURN_CREDENTIAL_TTL_MS / 2

/** Pause outbound after this much continuous transmit; awaken or next turn resumes. */
export const CAMERA_TRANSMIT_PAUSE_MS = 2 * 60 * 1000
