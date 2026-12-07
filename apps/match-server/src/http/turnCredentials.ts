import { isRecord } from '../json'
import { TURN_CREDENTIAL_TTL_SECONDS } from '../match/constants'

export interface IceServer {
  urls: string | string[]
  username?: string
  credential?: string
}

export type MintTurnResult =
  | { ok: true; iceServers: IceServer[] }
  | { ok: false; error: 'turn_not_configured' | 'turn_unavailable'; status: 503 | 502 }

const isIceServer = (value: unknown): value is IceServer => {
  if (!isRecord(value)) {
    return false
  }
  if (!(
    typeof value.urls === 'string' ||
    (Array.isArray(value.urls) && value.urls.every((url) => typeof url === 'string'))
  )) {
    return false
  }
  if (value.username !== undefined && typeof value.username !== 'string') {
    return false
  }
  if (value.credential !== undefined && typeof value.credential !== 'string') {
    return false
  }
  return true
}

/**
 * Parse Cloudflare Realtime TURN mint responses.
 * Prefer `generate-ice-servers` (`{ iceServers: [...] }`, HTTP 201).
 * Legacy `generate` returned a single `iceServers` object.
 */
export const parseTurnIceServersResponse = (body: unknown): IceServer[] => {
  if (!isRecord(body)) {
    return []
  }

  const raw = body.iceServers
  if (Array.isArray(raw)) {
    return raw.filter(isIceServer)
  }
  if (isIceServer(raw)) {
    return [raw]
  }
  return []
}

/**
 * Mints short-lived ICE servers from Cloudflare Realtime TURN.
 * One call ⇒ one ephemeral username/credential set for one peer.
 * Never logs credentials.
 *
 * @see https://developers.cloudflare.com/realtime/turn/generate-credentials/
 */
export const mintTurnIceServers = async (env: Env): Promise<MintTurnResult> => {
  const keyId = env.TURN_KEY_ID as string | undefined
  const apiToken = env.TURN_API_TOKEN as string | undefined

  if (keyId === undefined || keyId === '' || apiToken === undefined || apiToken === '') {
    return { ok: false, error: 'turn_not_configured', status: 503 }
  }

  let response: Response

  try {
    response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: TURN_CREDENTIAL_TTL_SECONDS }),
      },
    )
  } catch {
    return { ok: false, error: 'turn_unavailable', status: 502 }
  }

  // Cloudflare documents 201 Created; accept any 2xx.
  if (!response.ok) {
    return { ok: false, error: 'turn_unavailable', status: 502 }
  }

  let body: unknown

  try {
    body = await response.json()
  } catch {
    return { ok: false, error: 'turn_unavailable', status: 502 }
  }

  const iceServers = parseTurnIceServersResponse(body)

  if (iceServers.length === 0) {
    return { ok: false, error: 'turn_unavailable', status: 502 }
  }

  return { ok: true, iceServers }
}

export const extractTurnUsernames = (iceServers: IceServer[]): string[] => {
  const usernames: string[] = []
  for (const entry of iceServers) {
    if (typeof entry.username === 'string' && entry.username.length > 0) {
      usernames.push(entry.username)
    }
  }
  return usernames
}

/** Best-effort revoke; failures are ignored. */
export const revokeTurnUsername = async (env: Env, username: string): Promise<void> => {
  const keyId = env.TURN_KEY_ID as string | undefined
  const apiToken = env.TURN_API_TOKEN as string | undefined

  if (keyId === undefined || keyId === '' || apiToken === undefined || apiToken === '') {
    return
  }

  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/${encodeURIComponent(username)}/revoke`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}` },
      },
    )
    if (!response.ok && response.status !== 204) {
      // Ignore revoke failures (credential may already be expired).
    }
  } catch {
    // Ignore network errors during revoke.
  }
}
