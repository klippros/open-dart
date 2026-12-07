import { GameModeId } from '@open-dart/game/types/gameMode'
import { parseGameSession } from '@open-dart/game/game/serializeGame'
import { supabaseClient } from '../supabase/client'
import { HISTORY_PAGE_SIZE } from '../history/historyPager'
import { isMatchServerConfigured, matchServerUrl } from './config'
import type {
  CreateMatchRequest,
  CreateMatchResponse,
  InProgressOnlineMatchRow,
  JoinMatchResponse,
  MatchPlayerSlot,
  MatchTicketResponse,
  OnlineMatchHistoryRow,
  OnlineMatchInvite,
  OnlineMatchSummary,
  PublicMatchState,
} from './types'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { MatchEndingKind, MatchStatus, PlayMode, V1_ONLINE_X01_CONFIG } from './types'
import {
  defaultOnlineGameConfigForMode,
  readOnlineGameConfig,
} from '@open-dart/game/game/onlineMatchSetup'
import type { OnlineMatchConfig, OnlineMatchMode } from '@open-dart/game/game/onlineMatchSetup'

export class MatchServerApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(message: string, status: number, code: string | null = null) {
    super(message)
    this.name = 'MatchServerApiError'
    this.status = status
    this.code = code
  }
}

const mapSupabaseRpcError = (message: string, fallbackMessage: string): MatchServerApiError => {
  const lower = message.toLowerCase()
  if (lower.includes('rate limited')) {
    return new MatchServerApiError(message, 429, 'rate_limited')
  }
  if (lower.includes('not authenticated')) {
    return new MatchServerApiError(message, 401, 'unauthorized')
  }
  if (lower.includes('invalid cursor')) {
    return new MatchServerApiError(message, 422, 'bad_request')
  }
  return new MatchServerApiError(fallbackMessage, 500, 'server_error')
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback

const readNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

export const getAccessToken = async (): Promise<string | null> => {
  if (supabaseClient === null) {
    return null
  }

  const { data, error } = await supabaseClient.auth.getSession()

  if (error !== null || data.session === null) {
    return null
  }

  return data.session.access_token
}

const requireMatchServerUrl = (): string => {
  if (!isMatchServerConfigured || matchServerUrl === undefined) {
    throw new MatchServerApiError('Match server is not configured', 503, 'not_configured')
  }

  return matchServerUrl.replace(/\/$/u, '')
}

const requireAccessToken = async (): Promise<string> => {
  const token = await getAccessToken()

  if (token === null) {
    throw new MatchServerApiError('Not signed in', 401, 'unauthorized')
  }

  return token
}

const readErrorPayload = async (
  response: Response,
): Promise<{ error?: string; message?: string }> => {
  try {
    const payload: unknown = await response.json()
    if (!isRecord(payload)) {
      return {}
    }

    return {
      ...(typeof payload.error === 'string' ? { error: payload.error } : {}),
      ...(typeof payload.message === 'string' ? { message: payload.message } : {}),
    }
  } catch {
    return {}
  }
}

const matchServerFetch = async (
  path: string,
  init: { method: string; accessToken: string; body?: string },
): Promise<unknown> => {
  const baseUrl = requireMatchServerUrl()
  const response = await fetch(`${baseUrl}${path}`, {
    method: init.method,
    body: init.body,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${init.accessToken}`,
    },
  })

  if (!response.ok) {
    const payload = await readErrorPayload(response)
    throw new MatchServerApiError(
      payload.message ?? payload.error ?? `Request failed (${response.status})`,
      response.status,
      payload.error ?? null,
    )
  }

  const payload: unknown = await response.json()
  return payload
}

export const buildV1CreateMatchBody = (
  legsToWin: number,
  startingPlayerSlot: MatchPlayerSlot,
): CreateMatchRequest => ({
  mode: GameModeId.X01,
  config: { ...V1_ONLINE_X01_CONFIG },
  legsToWin,
  startingPlayerSlot,
})

export const buildOnlineCreateMatchBody = (
  mode: OnlineMatchMode,
  config: OnlineMatchConfig,
  legsToWin: number,
  startingPlayerSlot: MatchPlayerSlot,
): CreateMatchRequest => ({
  mode,
  config,
  legsToWin,
  startingPlayerSlot,
})

const asCreateMatchResponse = (payload: unknown): CreateMatchResponse => {
  if (
    !isRecord(payload) ||
    typeof payload.matchId !== 'string' ||
    typeof payload.inviteToken !== 'string' ||
    !isPublicMatchState(payload.state)
  ) {
    throw new MatchServerApiError('Invalid create match response', 500, 'invalid_response')
  }

  return {
    matchId: payload.matchId,
    inviteToken: payload.inviteToken,
    state: payload.state,
  }
}

const asJoinMatchResponse = (payload: unknown): JoinMatchResponse => {
  if (
    !isRecord(payload) ||
    typeof payload.matchId !== 'string' ||
    !isPublicMatchState(payload.state)
  ) {
    throw new MatchServerApiError('Invalid join match response', 500, 'invalid_response')
  }

  return {
    matchId: payload.matchId,
    state: payload.state,
  }
}

const asMatchTicketResponse = (payload: unknown): MatchTicketResponse => {
  if (
    !isRecord(payload) ||
    typeof payload.token !== 'string' ||
    typeof payload.expiresAt !== 'number'
  ) {
    throw new MatchServerApiError('Invalid ticket response', 500, 'invalid_response')
  }

  return {
    token: payload.token,
    expiresAt: payload.expiresAt,
  }
}

export const createMatch = async (
  legsToWin: number,
  startingPlayerSlot: MatchPlayerSlot,
  options?: {
    mode?: OnlineMatchMode
    config?: OnlineMatchConfig
  },
): Promise<CreateMatchResponse> => {
  const accessToken = await requireAccessToken()
  const mode = options?.mode ?? GameModeId.X01
  const config = options?.config ?? defaultOnlineGameConfigForMode(mode)
  const payload = await matchServerFetch('/v1/matches', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(buildOnlineCreateMatchBody(mode, config, legsToWin, startingPlayerSlot)),
  })

  return asCreateMatchResponse(payload)
}

export const joinMatch = async (
  matchId: string,
  inviteToken: string,
): Promise<JoinMatchResponse> => {
  const accessToken = await requireAccessToken()
  const payload = await matchServerFetch(`/v1/matches/${matchId}/join`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ inviteToken }),
  })

  return asJoinMatchResponse(payload)
}

export const fetchMatchTicket = async (matchId: string): Promise<MatchTicketResponse> => {
  const accessToken = await requireAccessToken()
  const payload = await matchServerFetch(`/v1/matches/${matchId}/ticket`, {
    method: 'POST',
    accessToken,
  })

  return asMatchTicketResponse(payload)
}

export interface TurnCredentialsResponse {
  iceServers: RTCIceServer[]
}

export interface CameraPairingResponse {
  token: string
  expiresAt: number
}

const isIceServer = (value: unknown): value is RTCIceServer => {
  if (!isRecord(value)) {
    return false
  }
  return typeof value.urls === 'string' || Array.isArray(value.urls)
}

const asTurnCredentialsResponse = (payload: unknown): TurnCredentialsResponse => {
  if (!isRecord(payload) || !Array.isArray(payload.iceServers)) {
    throw new MatchServerApiError('Invalid TURN credentials response', 500, 'invalid_response')
  }

  const iceServers = payload.iceServers.filter(isIceServer)
  if (iceServers.length === 0) {
    throw new MatchServerApiError('Invalid TURN credentials response', 500, 'invalid_response')
  }

  return { iceServers }
}

const asCameraPairingResponse = (payload: unknown): CameraPairingResponse => {
  if (
    !isRecord(payload) ||
    typeof payload.token !== 'string' ||
    typeof payload.expiresAt !== 'number'
  ) {
    throw new MatchServerApiError('Invalid camera pairing response', 500, 'invalid_response')
  }

  return { token: payload.token, expiresAt: payload.expiresAt }
}

export const fetchTurnCredentials = async (matchId: string): Promise<TurnCredentialsResponse> => {
  const accessToken = await requireAccessToken()
  const payload = await matchServerFetch(`/v1/matches/${matchId}/turn-credentials`, {
    method: 'POST',
    accessToken,
  })

  return asTurnCredentialsResponse(payload)
}

export const createCameraPairing = async (matchId: string): Promise<CameraPairingResponse> => {
  const accessToken = await requireAccessToken()
  const payload = await matchServerFetch(`/v1/matches/${matchId}/camera-pairing`, {
    method: 'POST',
    accessToken,
  })

  return asCameraPairingResponse(payload)
}

export const buildMatchWebSocketUrl = (matchId: string, ticket: string): string => {
  const baseUrl = requireMatchServerUrl()
  const url = new URL(`${baseUrl}/v1/matches/${matchId}/ws`)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('ticket', ticket)
  return url.toString()
}

export const buildCameraWebSocketUrl = (matchId: string, token: string): string => {
  const baseUrl = requireMatchServerUrl()
  const url = new URL(`${baseUrl}/v1/matches/${matchId}/camera-ws`)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('token', token)
  return url.toString()
}

export const buildCameraPairingAbsoluteUrl = (
  matchId: string,
  token: string,
  origin = window.location.origin,
  baseUrl: string = typeof import.meta.env.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/',
): string => {
  const basePath = baseUrl.replace(/\/$/u, '')
  const params = new URLSearchParams({ token, matchId })
  return `${origin}${basePath}/match/camera?${params.toString()}`
}

export const buildInvitePath = (inviteToken: string): string => `/match/join/${inviteToken}`

export const buildInviteAbsoluteUrl = (
  inviteToken: string,
  origin = window.location.origin,
  baseUrl: string = typeof import.meta.env.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/',
): string => {
  const basePath = baseUrl.replace(/\/$/u, '')
  return `${origin}${basePath}${buildInvitePath(inviteToken)}`
}

export const buildMatchPath = (matchId: string): string => `/match/${matchId}`

const mapInviteRow = (row: Record<string, unknown>): OnlineMatchInvite => ({
  matchId: readString(row.match_id),
  status: readString(row.status),
  creatorUserId: readString(row.creator_user_id),
  creatorDisplayName: readString(row.creator_display_name, 'Opponent'),
  mode: readString(row.mode),
  config: readOnlineGameConfig(row.config, readString(row.mode)),
  legsToWin: readNumber(row.legs_to_win),
  startingPlayerSlot: readNumber(row.starting_player_slot),
  playerCount: readNumber(row.player_count),
})

export const lookupOnlineMatchInvite = async (
  inviteToken: string,
): Promise<OnlineMatchInvite | null> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('lookup_online_match_invite', {
    p_invite_token: inviteToken,
  })

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, 'Could not look up online match invite')
  }

  const data: unknown = result.data
  const rows = Array.isArray(data) ? data : data === null || data === undefined ? [] : [data]
  const first: unknown = rows[0]

  if (!isRecord(first)) {
    return null
  }

  return mapInviteRow(first)
}

const isMatchStatus = (value: string): value is MatchStatus =>
  (Object.values(MatchStatus) as string[]).includes(value)

const isPlayMode = (value: string): value is PlayMode =>
  (Object.values(PlayMode) as string[]).includes(value)

const isMatchEndingKind = (value: string): value is MatchEndingKind =>
  (Object.values(MatchEndingKind) as string[]).includes(value)

const isGameModeId = (value: string): value is GameModeId =>
  (Object.values(GameModeId) as string[]).includes(value)

const mapInProgressRow = (row: Record<string, unknown>): InProgressOnlineMatchRow | null => {
  if (typeof row.id !== 'string') {
    return null
  }

  const statusRaw = readString(row.status)

  if (!isMatchStatus(statusRaw)) {
    return null
  }

  return {
    id: row.id,
    status: statusRaw,
    mode: readString(row.mode),
    legs_to_win: readNumber(row.legs_to_win),
    invite_token: readString(row.invite_token),
  }
}

export const getMyInProgressOnlineMatch = async (): Promise<InProgressOnlineMatchRow | null> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('get_my_in_progress_online_match')

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, 'Could not load in-progress online match')
  }

  const data: unknown = result.data
  const rows = Array.isArray(data) ? data : data === null || data === undefined ? [] : [data]
  const first: unknown = rows[0]

  if (!isRecord(first)) {
    return null
  }

  return mapInProgressRow(first)
}

const readStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

const readNullableStringArray = (value: unknown): (string | null)[] =>
  Array.isArray(value) ? value.map((item) => (typeof item === 'string' ? item : null)) : []

const resolveOpponent = (
  viewerUserId: string,
  playerUserIds: (string | null)[],
  playerDisplayNames: string[],
): { opponentUserId: string | null; opponentDisplayName: string | null } => {
  const opponentIndex = playerUserIds.findIndex((id) => id !== viewerUserId)

  if (opponentIndex < 0) {
    return { opponentUserId: null, opponentDisplayName: null }
  }

  const opponentUserId = playerUserIds[opponentIndex]
  return {
    opponentUserId: typeof opponentUserId === 'string' ? opponentUserId : null,
    opponentDisplayName: playerDisplayNames[opponentIndex] ?? null,
  }
}

const mapSummaryRow = (
  row: Record<string, unknown>,
  viewerUserId: string,
): OnlineMatchSummary | null => {
  if (typeof row.id !== 'string') {
    return null
  }

  const statusRaw = readString(row.status)
  const playModeRaw = readString(row.play_mode)
  const endingKindRaw = readString(row.ending_kind)
  const modeRaw = readString(row.mode)

  if (
    !isMatchStatus(statusRaw) ||
    !isPlayMode(playModeRaw) ||
    !isMatchEndingKind(endingKindRaw) ||
    !isGameModeId(modeRaw)
  ) {
    return null
  }

  const playerUserIds = readNullableStringArray(row.player_user_ids)
  const playerDisplayNames = readStringArray(row.player_display_names)
  const opponent = resolveOpponent(viewerUserId, playerUserIds, playerDisplayNames)

  return {
    id: row.id,
    status: statusRaw,
    playMode: playModeRaw,
    mode: modeRaw,
    x01StartScore:
      typeof row.x01_start_score === 'number' && Number.isInteger(row.x01_start_score)
        ? row.x01_start_score
        : null,
    claimTheBoardAimMode:
      typeof row.claim_the_board_aim_mode === 'string' ? row.claim_the_board_aim_mode : null,
    legsToWin: readNumber(row.legs_to_win, 1),
    endingKind: endingKindRaw,
    winnerUserId: typeof row.winner_user_id === 'string' ? row.winner_user_id : null,
    winnerSlot:
      typeof row.winner_slot === 'number' && Number.isInteger(row.winner_slot)
        ? row.winner_slot
        : null,
    creatorUserId: typeof row.creator_user_id === 'string' ? row.creator_user_id : null,
    completedAt: typeof row.completed_at === 'string' ? row.completed_at : null,
    createdAt: readString(row.created_at),
    playerUserIds,
    playerDisplayNames,
    opponentUserId: opponent.opponentUserId,
    opponentDisplayName: opponent.opponentDisplayName,
    resultLabel: typeof row.result_label === 'string' ? row.result_label : null,
  }
}

const parseRpcRows = (data: unknown): Record<string, unknown>[] => {
  const rows = Array.isArray(data) ? data : data === null || data === undefined ? [] : [data]
  return rows.filter(isRecord)
}

export interface ListOnlineMatchSummariesOptions {
  beforeCompletedAt?: string | null
  beforeId?: string | null
  limit?: number
  completedAfter?: string | null
}

export const listMyOnlineMatchSummaries = async (
  viewerUserId: string,
  options: ListOnlineMatchSummariesOptions = {},
): Promise<OnlineMatchSummary[]> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('list_my_online_match_summaries', {
    p_before_completed_at: options.beforeCompletedAt ?? null,
    p_before_id: options.beforeId ?? null,
    p_limit: options.limit ?? HISTORY_PAGE_SIZE,
    p_completed_after: options.completedAfter ?? null,
  })

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, 'Could not load online match summaries')
  }

  return parseRpcRows(result.data)
    .map((row) => mapSummaryRow(row, viewerUserId))
    .filter((row): row is OnlineMatchSummary => row !== null)
}

export const listUserOnlineMatches = async (
  viewerUserId: string,
  profileUserId: string,
  options: ListOnlineMatchSummariesOptions = {},
): Promise<OnlineMatchSummary[]> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('list_user_online_matches', {
    p_user_id: profileUserId,
    p_before_completed_at: options.beforeCompletedAt ?? null,
    p_before_id: options.beforeId ?? null,
    p_limit: options.limit ?? HISTORY_PAGE_SIZE,
  })

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, 'Could not load online match sessions')
  }

  return parseRpcRows(result.data)
    .map((row) => mapSummaryRow(row, viewerUserId))
    .filter((row): row is OnlineMatchSummary => row !== null)
}

export const getMyOnlineMatchDetail = async (
  viewerUserId: string,
  matchId: string,
): Promise<OnlineMatchHistoryRow | null> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('get_my_online_match_detail', {
    p_match_id: matchId,
  })

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, result.error.message)
  }

  const first = parseRpcRows(result.data)[0]
  if (first === undefined) {
    return null
  }

  const summary = mapSummaryRow(first, viewerUserId)
  if (summary === null || first.scorecard_version !== 1) {
    return null
  }

  let session: GameSession | null = null
  if (first.session !== null && first.session !== undefined) {
    try {
      session = parseGameSession(JSON.stringify(first.session))
    } catch {
      session = null
    }
  }

  return { ...summary, scorecardVersion: 1, session }
}

export interface ListMyOnlineMatchSessionsOptions {
  completedAfter?: string | null
  beforeCompletedAt?: string | null
  beforeId?: string | null
  /** When set, SQL applies this page size (capped at 1000). Null means unlimited. */
  limit?: number | null
}

export interface OnlineMatchSessionRow {
  id: string
  completedAt: string
  session: GameSession
}

const EXPORT_SESSION_PAGE_SIZE = 1000

const parseOnlineMatchSessionRow = (row: Record<string, unknown>): OnlineMatchSessionRow | null => {
  if (typeof row.id !== 'string' || typeof row.completed_at !== 'string') {
    return null
  }

  if (row.session === null || row.session === undefined) {
    return null
  }

  try {
    return {
      id: row.id,
      completedAt: row.completed_at,
      session: parseGameSession(JSON.stringify(row.session)),
    }
  } catch {
    return null
  }
}

export const listMyOnlineMatchSessionPage = async (
  options: ListMyOnlineMatchSessionsOptions = {},
): Promise<OnlineMatchSessionRow[]> => {
  if (supabaseClient === null) {
    throw new MatchServerApiError('Supabase is not configured', 503, 'not_configured')
  }

  const result = await supabaseClient.rpc('list_my_online_match_sessions', {
    p_completed_after: options.completedAfter ?? null,
    p_before_completed_at: options.beforeCompletedAt ?? null,
    p_before_id: options.beforeId ?? null,
    p_limit: options.limit ?? null,
  })

  if (result.error !== null) {
    throw mapSupabaseRpcError(result.error.message, result.error.message)
  }

  return parseRpcRows(result.data)
    .map(parseOnlineMatchSessionRow)
    .filter((row): row is OnlineMatchSessionRow => row !== null)
}

/** Loads every history match session for the caller, paging past the PostgREST row cap. */
export const listAllMyOnlineMatchSessions = async (
  completedAfter: string | null = null,
): Promise<OnlineMatchSessionRow[]> => {
  const rows: OnlineMatchSessionRow[] = []
  let beforeCompletedAt: string | null = null
  let beforeId: string | null = null

  for (;;) {
    const page = await listMyOnlineMatchSessionPage({
      completedAfter,
      beforeCompletedAt,
      beforeId,
      limit: EXPORT_SESSION_PAGE_SIZE,
    })

    if (page.length === 0) {
      break
    }

    rows.push(...page)

    if (page.length < EXPORT_SESSION_PAGE_SIZE) {
      break
    }

    const last = page[page.length - 1]
    if (last === undefined) {
      break
    }

    beforeCompletedAt = last.completedAt
    beforeId = last.id
  }

  return rows
}

export const listMyOnlineMatchSessions = async (
  _viewerUserId: string,
  completedAfter: string | null = null,
): Promise<GameSession[]> => {
  const page = await listMyOnlineMatchSessionPage({
    completedAfter,
    limit: null,
  })

  return page.map((row) => row.session)
}

/** @deprecated Prefer listMyOnlineMatchSummaries / listMyOnlineMatchSessions. */
export const listMyOnlineMatchHistory = async (
  viewerUserId: string,
): Promise<OnlineMatchHistoryRow[]> => {
  const summaries = await listMyOnlineMatchSummaries(viewerUserId, {
    limit: HISTORY_PAGE_SIZE,
  })
  const rows: OnlineMatchHistoryRow[] = []
  for (const summary of summaries) {
    rows.push({
      id: summary.id,
      status: summary.status,
      playMode: summary.playMode,
      mode: summary.mode,
      x01StartScore: summary.x01StartScore,
      claimTheBoardAimMode: summary.claimTheBoardAimMode,
      legsToWin: summary.legsToWin,
      endingKind: summary.endingKind,
      winnerUserId: summary.winnerUserId,
      winnerSlot: summary.winnerSlot,
      creatorUserId: summary.creatorUserId,
      completedAt: summary.completedAt,
      createdAt: summary.createdAt,
      playerUserIds: summary.playerUserIds,
      playerDisplayNames: summary.playerDisplayNames,
      opponentUserId: summary.opponentUserId,
      opponentDisplayName: summary.opponentDisplayName,
      resultLabel: summary.resultLabel,
      scorecardVersion: 1,
      session: null,
    })
  }
  return rows
}

export const isPublicMatchState = (value: unknown): value is PublicMatchState => {
  if (!isRecord(value)) {
    return false
  }

  return typeof value.matchId === 'string' && typeof value.status === 'string'
}
