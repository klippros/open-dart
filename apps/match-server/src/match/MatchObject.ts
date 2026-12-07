import { DurableObject } from 'cloudflare:workers'
import { LEGS_TO_WIN_MAX, LEGS_TO_WIN_MIN } from '@open-dart/game/types/match'
import { isUuid } from '../ids'
import { isJsonObject, isRecord } from '../json'
import { deleteDeadline, dueDeadlineKinds, scheduleEarliestAlarm, upsertDeadline } from './alarms'
import { processAsyncFinalizeAlarm, resolveAsyncDeadline } from './alarmHandlers'
import { broadcast, serializeErrorMessage, serializeStateMessage } from './broadcast'
import { commandFailure, commandSuccess, parseMatchCommand } from './commands'
import {
  clearAllCameraData,
  clearConfirmedCamera,
  CameraEndReason,
  CameraMessageKind,
  createPairingToken,
  earliestCameraLimitAt,
  hasCameraData,
  isViewerWatching,
  listCameraLimitDueUserIds,
  listConfirmedCameras,
  parseCameraMessage,
  readConfirmedCameraId,
  readSocketIdentity,
  redeemPairingToken,
  serializeCameraMessage,
  setConfirmedCamera,
  setViewerWatching,
  SocketRole,
} from './camera'
import type { CameraMessage, CameraPairing } from './camera'
import {
  CAMERA_CLOSE_CODE,
  CAMERA_MESSAGE_MAX_CHARS,
  computeIndexSyncRetryDelayMs,
  MATCH_CAMERA_TOKEN_HEADER,
  MATCH_USER_HEADER,
  WAITING_TIMEOUT_MS,
} from './constants'
import { publishMatchIndex } from './indexSync'
import {
  acceptCancel,
  abandonMatch,
  persistPing as applyPersistPing,
  proposeCancel,
  startAsync,
  withdrawCancel,
} from './lifecycleCommands'
import { mintTurnIceServers } from '../http/turnCredentials'
import { completeFromPendingFinalization, persistCancelled, persistTerminal } from './matchPersist'
import { correctVisit, finishMatch, recordDarts, recordVisitScore, undoVisit } from './playCommands'
import {
  bumpIndexSyncRetry,
  clearIndexSyncPending,
  findOpenSlot,
  findPlayer,
  hasIndexSyncPending,
  loadPublicMatchState,
  markIndexSyncPending,
  matchExists,
  migrateMatchSchema,
} from './schema'
import { beginMatch, cancelWaiting, kickPlayer, leaveWaiting } from './waitingCommands'
import { parsePublicDartThrows } from './dartPayload'
import {
  ClientMessageType,
  CommandErrorCode,
  DeadlineKind,
  MatchCommandName,
  MatchEndingKind,
  MatchStatus,
  PlayMode,
  TERMINAL_STATUSES,
} from './types'
import type {
  CommandResult,
  InitMatchInput,
  JoinMatchInput,
  MatchCommand,
  PublicMatchState,
  TicketInspection,
  TurnInspection,
} from './types'

/** User id of a player socket. Camera sockets are never treated as players. */
const readSocketUserId = (socket: WebSocket): string | null => {
  const identity = readSocketIdentity(socket)

  if (identity === null || identity.role !== SocketRole.Player) {
    return null
  }

  return identity.userId
}

export type CameraPairingResult =
  ({ ok: true } & CameraPairing) | { ok: false; code: CommandErrorCode; message: string }

export class MatchObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    void ctx.blockConcurrencyWhile(() => {
      migrateMatchSchema(this.ctx.storage.sql)
      return Promise.resolve()
    })
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async init(input: InitMatchInput): Promise<CommandResult> {
    const sql = this.ctx.storage.sql

    if (this.ctx.id.name !== input.matchId) {
      return commandFailure(CommandErrorCode.Invalid, 'Match id does not match this object')
    }

    if (matchExists(sql)) {
      return commandFailure(CommandErrorCode.Invalid, 'Match already exists')
    }

    if (!isUuid(input.matchId) || !isUuid(input.creatorUserId) || !isUuid(input.inviteToken)) {
      return commandFailure(
        CommandErrorCode.Invalid,
        'Match, invite, and creator ids must be UUIDs',
      )
    }

    if (input.legsToWin < LEGS_TO_WIN_MIN || input.legsToWin > LEGS_TO_WIN_MAX) {
      return commandFailure(CommandErrorCode.Invalid, 'legsToWin is out of range')
    }

    if (
      input.startingPlayerSlot !== 0 &&
      input.startingPlayerSlot !== 1 &&
      input.startingPlayerSlot !== 2
    ) {
      return commandFailure(
        CommandErrorCode.Invalid,
        'startingPlayerSlot must be 0, 1, or 2 (random)',
      )
    }

    if (!isJsonObject(input.config)) {
      return commandFailure(CommandErrorCode.Invalid, 'config must be an object')
    }

    const now = Date.now()
    const waitingExpiresAt = now + WAITING_TIMEOUT_MS

    sql.exec(
      `
        INSERT INTO match_state (
          id, creator_user_id, status, play_mode, mode, config_json,
          legs_to_win, starting_player_slot, created_at, updated_at,
          started_at, session_json, ending_kind, winner_user_id, invite_token,
          turn_index, pending_finalization, completed_at, result_payload_json, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, NULL, 0, NULL, NULL, 1)
      `,
      input.matchId,
      input.creatorUserId,
      MatchStatus.Waiting,
      PlayMode.Synchronous,
      input.mode,
      JSON.stringify(input.config),
      input.legsToWin,
      input.startingPlayerSlot,
      now,
      now,
      input.inviteToken,
    )
    sql.exec(
      `
        INSERT INTO match_players (
          user_id, slot, joined_at, abandoned_at, connected, last_seen_at, last_visit_at
        )
        VALUES (?, 0, ?, NULL, 0, NULL, NULL)
      `,
      input.creatorUserId,
      now,
    )
    upsertDeadline(sql, DeadlineKind.WaitingExpiresAt, waitingExpiresAt)
    // HTTP createMatch awaits publishMatchIndex and rolls back on conflict.
    await this.afterPersist({ publishIndex: false })

    const state = loadPublicMatchState(sql)

    if (state === null) {
      return commandFailure(CommandErrorCode.NotFound, 'Match was not stored')
    }

    return commandSuccess(state)
  }

  inspectForTicket(userId: string): TicketInspection {
    const sql = this.ctx.storage.sql

    if (!matchExists(sql)) {
      return { kind: 'missing' }
    }

    if (findPlayer(sql, userId) === null) {
      return { kind: 'forbidden' }
    }

    return { kind: 'ok' }
  }

  inspectForTurn(userId: string): TurnInspection {
    const inspection = this.inspectForTicket(userId)

    if (inspection.kind !== 'ok') {
      return inspection
    }

    return this.isCameraAllowed() ? inspection : { kind: 'not_active' }
  }

  createCameraPairing(userId: string): CameraPairingResult {
    const sql = this.ctx.storage.sql

    if (findPlayer(sql, userId) === null) {
      return {
        ok: false,
        code: CommandErrorCode.Unauthorized,
        message: 'Not a member of this match',
      }
    }

    if (!this.isCameraAllowed()) {
      return { ok: false, code: CommandErrorCode.Invalid, message: 'Camera is not available' }
    }

    return { ok: true, ...createPairingToken(sql, userId, Date.now()) }
  }

  /**
   * Account-deletion release: cancel lobbies the user owns, leave lobbies they
   * joined, or abandon an active match so the opponent wins.
   */
  async releaseForAccountDeletion(userId: string): Promise<CommandResult> {
    const sql = this.ctx.storage.sql
    const state = loadPublicMatchState(sql)

    if (state === null) {
      return commandFailure(CommandErrorCode.NotFound, 'Match not found')
    }

    if (findPlayer(sql, userId) === null) {
      return commandFailure(CommandErrorCode.Unauthorized, 'Not a member of this match')
    }

    if (TERMINAL_STATUSES.has(state.status)) {
      return commandSuccess(state)
    }

    if (state.status === MatchStatus.Waiting) {
      if (state.creatorUserId === userId) {
        const cancelResult = await this.persistCancelWaiting(userId)
        return cancelResult
      }

      const leaveResult = await this.persistLeaveWaiting(userId)
      return leaveResult
    }

    if (state.status === MatchStatus.Active) {
      const abandonResult = await this.persistAbandonMatch(userId)
      return abandonResult
    }

    return commandFailure(CommandErrorCode.Invalid, 'Match cannot be released')
  }

  async join(input: JoinMatchInput): Promise<CommandResult> {
    const sql = this.ctx.storage.sql
    const state = loadPublicMatchState(sql)

    if (state === null) {
      return commandFailure(CommandErrorCode.NotFound, 'Match not found')
    }

    if (!isUuid(input.userId)) {
      return commandFailure(CommandErrorCode.Invalid, 'User id must be a UUID')
    }

    if (input.inviteToken !== state.inviteToken) {
      return commandFailure(CommandErrorCode.Forbidden, 'Invite token does not match')
    }

    if (TERMINAL_STATUSES.has(state.status)) {
      return commandFailure(CommandErrorCode.Terminal, 'Match is no longer joinable')
    }

    if (state.status !== MatchStatus.Waiting) {
      return commandFailure(CommandErrorCode.Invalid, 'Match is not waiting')
    }

    if (findPlayer(sql, input.userId) !== null) {
      return commandSuccess(state)
    }

    const slot = findOpenSlot(sql)

    if (slot === null) {
      return commandFailure(CommandErrorCode.Conflict, 'Match is full')
    }

    const now = Date.now()
    sql.exec(
      `
        INSERT INTO match_players (
          user_id, slot, joined_at, abandoned_at, connected, last_seen_at, last_visit_at
        )
        VALUES (?, ?, ?, NULL, 0, NULL, NULL)
      `,
      input.userId,
      slot,
      now,
    )
    sql.exec('UPDATE match_state SET updated_at = ?, version = version + 1', now)

    // HTTP joinMatch awaits publishMatchIndex and rolls back on conflict.
    const joined = await this.finishMutation({ publishIndex: false })
    return joined
  }

  async applyCommand(userId: string, command: MatchCommand): Promise<CommandResult> {
    const sql = this.ctx.storage.sql
    const state = loadPublicMatchState(sql)

    if (state === null) {
      return commandFailure(CommandErrorCode.NotFound, 'Match not found')
    }

    if (findPlayer(sql, userId) === null) {
      return commandFailure(CommandErrorCode.Unauthorized, 'Not a member of this match')
    }

    if (command.name !== MatchCommandName.GetState && TERMINAL_STATUSES.has(state.status)) {
      return commandFailure(CommandErrorCode.Terminal, 'Match is no longer in play')
    }

    switch (command.name) {
      case MatchCommandName.GetState:
        return commandSuccess(state)
      case MatchCommandName.Ping: {
        const pingResult = await this.persistPing(userId)
        return pingResult
      }
      case MatchCommandName.CancelWaiting: {
        const cancelResult = await this.persistCancelWaiting(userId)
        return cancelResult
      }
      case MatchCommandName.KickPlayer: {
        const kickResult = await this.persistKickPlayer(userId, command.targetUserId)
        return kickResult
      }
      case MatchCommandName.LeaveWaiting: {
        const leaveResult = await this.persistLeaveWaiting(userId)
        return leaveResult
      }
      case MatchCommandName.BeginMatch: {
        const beginResult = await this.persistBeginMatch(userId)
        return beginResult
      }
      case MatchCommandName.RecordVisit: {
        const darts = parsePublicDartThrows(command.darts)
        if (darts === null) {
          return commandFailure(CommandErrorCode.Invalid, 'Invalid darts payload')
        }
        const recordResult = await this.persistRecordDarts(userId, darts)
        return recordResult
      }
      case MatchCommandName.RecordVisitScore: {
        const scoreResult = await this.persistRecordVisitScore(userId, command.score)
        return scoreResult
      }
      case MatchCommandName.UndoVisit: {
        const undoResult = await this.persistUndoVisit(userId)
        return undoResult
      }
      case MatchCommandName.CorrectVisit: {
        const correctResult = await this.persistCorrectVisit(userId, command)
        return correctResult
      }
      case MatchCommandName.FinishMatch: {
        const finishResult = await this.persistFinishMatch(userId)
        return finishResult
      }
      case MatchCommandName.StartAsync: {
        const startAsyncResult = await this.persistStartAsync(userId)
        return startAsyncResult
      }
      case MatchCommandName.AbandonMatch: {
        const abandonResult = await this.persistAbandonMatch(userId)
        return abandonResult
      }
      case MatchCommandName.ProposeCancel: {
        const proposeResult = await this.persistProposeCancel(userId)
        return proposeResult
      }
      case MatchCommandName.WithdrawCancel: {
        const withdrawResult = await this.persistWithdrawCancel(userId)
        return withdrawResult
      }
      case MatchCommandName.AcceptCancel: {
        const acceptResult = await this.persistAcceptCancel(userId)
        return acceptResult
      }
      default:
        return commandFailure(CommandErrorCode.Invalid, 'Unknown command')
    }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 })
    }

    const cameraToken = request.headers.get(MATCH_CAMERA_TOKEN_HEADER)

    if (cameraToken !== null) {
      return this.acceptCameraSocket(cameraToken)
    }

    const userId = request.headers.get(MATCH_USER_HEADER)

    if (userId === null || !isUuid(userId)) {
      return new Response('Unauthorized', { status: 401 })
    }

    if (findPlayer(this.ctx.storage.sql, userId) === null) {
      return new Response('Forbidden', { status: 403 })
    }

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ role: SocketRole.Player, userId })
    this.setPlayerConnected(userId, true)
    await this.afterPersist()
    this.sendPresence([server])

    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const identity = readSocketIdentity(socket)

    if (identity === null) {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Unauthorized, 'Missing socket identity'),
        ),
      )
      return
    }

    if (typeof message !== 'string') {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Invalid, 'Binary messages are not supported'),
        ),
      )
      return
    }

    if (message.length > CAMERA_MESSAGE_MAX_CHARS) {
      socket.send(
        serializeErrorMessage(commandFailure(CommandErrorCode.Invalid, 'Message is too large')),
      )
      return
    }

    let parsed: unknown

    try {
      parsed = JSON.parse(message)
    } catch {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Invalid, 'Command is not valid JSON'),
        ),
      )
      return
    }

    if (isRecord(parsed) && parsed.type === ClientMessageType.Camera) {
      this.handleCameraMessage(socket, identity, parsed)
      return
    }

    if (!isRecord(parsed) || parsed.type !== ClientMessageType.Command) {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Invalid, 'Expected a command message'),
        ),
      )
      return
    }

    const commandId = typeof parsed.id === 'string' ? parsed.id : undefined

    if (identity.role !== SocketRole.Player) {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Forbidden, 'Camera sockets cannot send commands'),
          commandId,
        ),
      )
      return
    }

    const userId = identity.userId
    const command = parseMatchCommand(parsed)

    if (command === null) {
      socket.send(
        serializeErrorMessage(
          commandFailure(CommandErrorCode.Invalid, 'Unknown command'),
          commandId,
        ),
      )
      return
    }

    const result = await this.applyCommand(userId, command)

    if (!result.ok || result.state === null) {
      socket.send(serializeErrorMessage(result, commandId))
      return
    }

    broadcast(this.playerSockets(), serializeStateMessage(result.state, commandId))
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    const identity = readSocketIdentity(socket)

    if (identity?.role === SocketRole.Camera) {
      this.handleCameraSocketClosed(socket, identity.userId, identity.cameraId)
    } else if (identity !== null) {
      const userId = identity.userId
      const stillConnected = this.playerSockets().some(
        (openSocket) => openSocket !== socket && readSocketUserId(openSocket) === userId,
      )
      this.setPlayerConnected(userId, stillConnected)
      if (!stillConnected) {
        this.handlePlayerSocketDisconnected(userId)
      }
      await this.afterPersist()
    }

    // Browser/wrangler may report 1005/1006; those are not valid close() arguments.
    if (code === 1000 || (code >= 3000 && code <= 4999)) {
      try {
        socket.close(code, reason)
      } catch {
        // Already closing / closed.
      }
    }
  }

  async alarm(): Promise<void> {
    const sql = this.ctx.storage.sql
    const now = Date.now()
    const dueKinds = dueDeadlineKinds(sql, now)
    let indexRetryDue = false

    for (const kind of dueKinds) {
      deleteDeadline(sql, kind)

      if (kind === DeadlineKind.IndexSyncRetry) {
        indexRetryDue = true
        continue
      }

      if (kind === DeadlineKind.WaitingExpiresAt) {
        const state = loadPublicMatchState(sql)

        if (state?.status === MatchStatus.Waiting) {
          persistTerminal(sql, MatchStatus.Cancelled, MatchEndingKind.LobbyTimeout)
        }
      }

      if (kind === DeadlineKind.IdleExpiresAt) {
        const state = loadPublicMatchState(sql)

        if (state?.status === MatchStatus.Active && state.playMode === PlayMode.Synchronous) {
          persistCancelled(sql, MatchEndingKind.IdleTimeout)
        }
      }

      if (kind === DeadlineKind.FinalizeAt) {
        const state = loadPublicMatchState(sql)

        if (state?.status === MatchStatus.Active && state.playMode === PlayMode.Asynchronous) {
          processAsyncFinalizeAlarm(sql, now)
        } else if (state?.status === MatchStatus.Active && state.pendingFinalization) {
          completeFromPendingFinalization(sql)
        }
      }

      if (kind === DeadlineKind.AsyncDeadlineAt) {
        const state = loadPublicMatchState(sql)

        if (state?.status === MatchStatus.Active && state.playMode === PlayMode.Asynchronous) {
          resolveAsyncDeadline(sql, now)
        }
      }

      if (kind === DeadlineKind.CameraLimit) {
        this.enforceCameraStreamLimits(now)
      }
    }

    if (indexRetryDue) {
      const state = loadPublicMatchState(sql)
      if (state !== null && hasIndexSyncPending(sql)) {
        await this.publishIndexAndHandleResult(state)
      }

      if (dueKinds.some((kind) => kind !== DeadlineKind.IndexSyncRetry)) {
        await this.afterPersist({ publishIndex: false })
      } else {
        await scheduleEarliestAlarm(this.ctx)
      }
      return
    }

    await this.afterPersist()
  }

  private async persistPing(userId: string): Promise<CommandResult> {
    applyPersistPing(this.ctx.storage.sql, userId)
    const finished = await this.finishMutation()
    return finished
  }

  private async persistCancelWaiting(userId: string): Promise<CommandResult> {
    const prepared = cancelWaiting(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared.result
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistKickPlayer(
    actorUserId: string,
    targetUserId: string,
  ): Promise<CommandResult> {
    const prepared = kickPlayer(this.ctx.storage.sql, actorUserId, targetUserId)

    if (!prepared.ok) {
      return prepared.result
    }

    if (prepared.closeSocketsForUserId !== undefined) {
      this.closeSocketsForUser(prepared.closeSocketsForUserId)
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistLeaveWaiting(userId: string): Promise<CommandResult> {
    const prepared = leaveWaiting(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared.result
    }

    if (prepared.closeSocketsForUserId !== undefined) {
      this.closeSocketsForUser(prepared.closeSocketsForUserId)
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistBeginMatch(userId: string): Promise<CommandResult> {
    const prepared = beginMatch(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistRecordDarts(
    userId: string,
    darts: NonNullable<ReturnType<typeof parsePublicDartThrows>>,
  ): Promise<CommandResult> {
    const prepared = recordDarts(this.ctx.storage.sql, userId, darts)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistRecordVisitScore(userId: string, score: number): Promise<CommandResult> {
    const prepared = recordVisitScore(this.ctx.storage.sql, userId, score)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistUndoVisit(userId: string): Promise<CommandResult> {
    const prepared = undoVisit(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistCorrectVisit(
    userId: string,
    command: Extract<MatchCommand, { name: MatchCommandName.CorrectVisit }>,
  ): Promise<CommandResult> {
    const prepared = correctVisit(this.ctx.storage.sql, userId, command)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistFinishMatch(userId: string): Promise<CommandResult> {
    const prepared = finishMatch(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistStartAsync(userId: string): Promise<CommandResult> {
    const prepared = startAsync(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistAbandonMatch(userId: string): Promise<CommandResult> {
    const prepared = abandonMatch(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistProposeCancel(userId: string): Promise<CommandResult> {
    const prepared = proposeCancel(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistWithdrawCancel(userId: string): Promise<CommandResult> {
    const prepared = withdrawCancel(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private async persistAcceptCancel(userId: string): Promise<CommandResult> {
    const prepared = acceptCancel(this.ctx.storage.sql, userId)

    if (!prepared.ok) {
      return prepared
    }

    const finished = await this.finishMutation()
    return finished
  }

  private isCameraAllowed(): boolean {
    const state = loadPublicMatchState(this.ctx.storage.sql)

    return (
      state !== null &&
      state.status === MatchStatus.Active &&
      state.playMode === PlayMode.Synchronous
    )
  }

  private playerSockets(): WebSocket[] {
    return this.ctx
      .getWebSockets()
      .filter((socket) => readSocketIdentity(socket)?.role === SocketRole.Player)
  }

  private cameraSockets(userId?: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((socket) => {
      const identity = readSocketIdentity(socket)
      return (
        identity?.role === SocketRole.Camera && (userId === undefined || identity.userId === userId)
      )
    })
  }

  private socketsForUser(userId: string, role?: SocketRole): WebSocket[] {
    return this.ctx.getWebSockets().filter((socket) => {
      const identity = readSocketIdentity(socket)
      return identity?.userId === userId && (role === undefined || identity.role === role)
    })
  }

  private sendPresence(sockets: WebSocket[]): void {
    broadcast(
      sockets,
      serializeCameraMessage(CameraMessageKind.Presence, {
        cameras: listConfirmedCameras(this.ctx.storage.sql),
      }),
    )
  }

  private async pushWatchTurnCredentials(
    viewerUserId: string,
    publisherUserId: string,
  ): Promise<void> {
    try {
      const [viewerTurn, publisherTurn] = await Promise.all([
        mintTurnIceServers(this.env),
        mintTurnIceServers(this.env),
      ])
      if (viewerTurn.ok) {
        broadcast(
          this.socketsForUser(viewerUserId, SocketRole.Player),
          serializeCameraMessage(CameraMessageKind.TurnCredentials, {
            iceServers: viewerTurn.iceServers,
          }),
        )
      } else {
        console.warn('WatchStart viewer TURN mint failed', viewerTurn.error)
      }
      if (publisherTurn.ok) {
        broadcast(
          this.socketsForUser(publisherUserId),
          serializeCameraMessage(CameraMessageKind.TurnCredentials, {
            iceServers: publisherTurn.iceServers,
          }),
        )
      } else {
        console.warn('WatchStart publisher TURN mint failed', publisherTurn.error)
      }
    } catch (error) {
      console.warn('WatchStart TURN mint crashed', error)
    }
  }

  private sendCameraError(socket: WebSocket, code: CommandErrorCode, message: string, id?: string) {
    socket.send(serializeErrorMessage(commandFailure(code, message), id))
  }

  private opponentUserId(userId: string): string | null {
    const state = loadPublicMatchState(this.ctx.storage.sql)
    return state?.players.find((player) => player.userId !== userId)?.userId ?? null
  }

  private async acceptCameraSocket(token: string): Promise<Response> {
    const sql = this.ctx.storage.sql

    if (!this.isCameraAllowed()) {
      return new Response('Camera is not available', { status: 409 })
    }

    const ownerUserId = redeemPairingToken(sql, token, Date.now())

    if (ownerUserId === null || findPlayer(sql, ownerUserId) === null) {
      return new Response('Invalid pairing token', { status: 403 })
    }

    const cameraId = crypto.randomUUID()
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ role: SocketRole.Camera, userId: ownerUserId, cameraId })

    const turn = await mintTurnIceServers(this.env)
    const iceServers = turn.ok ? turn.iceServers : []
    const state = loadPublicMatchState(sql)

    server.send(
      serializeCameraMessage(CameraMessageKind.CameraLinked, {
        cameraId,
        userId: ownerUserId,
        opponentUserId: this.opponentUserId(ownerUserId),
        iceServers,
        activePlayerId: state?.activePlayerId ?? null,
      }),
    )
    broadcast(
      this.socketsForUser(ownerUserId, SocketRole.Player),
      serializeCameraMessage(CameraMessageKind.CameraLinked, { cameraId, userId: ownerUserId }),
    )

    return new Response(null, { status: 101, webSocket: client })
  }

  private handleCameraSocketClosed(
    socket: WebSocket,
    userId: string,
    cameraId: string | null,
  ): void {
    const sql = this.ctx.storage.sql
    const stillLinked = this.cameraSockets(userId).some(
      (openSocket) =>
        openSocket !== socket && readSocketIdentity(openSocket)?.cameraId === cameraId,
    )

    if (cameraId === null || stillLinked || readConfirmedCameraId(sql, userId) !== cameraId) {
      return
    }

    this.clearConfirmedAndNotify(userId, CameraEndReason.CameraDisconnected)
  }

  /**
   * Last player socket for this user is gone (tab close, reload, network drop).
   * Drop their camera announcement and watch consent so the opponent cannot keep
   * a stale Watch button or frozen peer.
   */
  private handlePlayerSocketDisconnected(userId: string): void {
    const sql = this.ctx.storage.sql
    const hadConfirmedCamera = readConfirmedCameraId(sql, userId) !== null
    const wasWatching = isViewerWatching(sql, userId)

    if (hadConfirmedCamera) {
      this.clearConfirmedAndNotify(userId, CameraEndReason.CameraDisconnected)
    }

    if (!wasWatching) {
      return
    }

    const opponentId = this.opponentUserId(userId)
    setViewerWatching(sql, userId, false)
    if (opponentId !== null) {
      broadcast(
        this.socketsForUser(opponentId),
        serializeCameraMessage(CameraMessageKind.WatchStop, { fromUserId: userId }),
      )
    }
    // clearConfirmedAndNotify already broadcast Presence when a camera was cleared.
    if (!hadConfirmedCamera) {
      this.sendPresence(this.playerSockets())
    }
  }

  private scheduleCameraLimitDeadline(): void {
    const sql = this.ctx.storage.sql
    const next = earliestCameraLimitAt(sql)
    if (next === null) {
      deleteDeadline(sql, DeadlineKind.CameraLimit)
    } else {
      upsertDeadline(sql, DeadlineKind.CameraLimit, next)
    }
    void scheduleEarliestAlarm(this.ctx)
  }

  private enforceCameraStreamLimits(now: number): void {
    const sql = this.ctx.storage.sql
    for (const userId of listCameraLimitDueUserIds(sql, now)) {
      this.clearConfirmedAndNotify(userId, CameraEndReason.StreamLimit)
    }
    this.scheduleCameraLimitDeadline()
  }

  private clearConfirmedAndNotify(userId: string, reason: CameraEndReason): void {
    const sql = this.ctx.storage.sql
    const opponentId = this.opponentUserId(userId)
    clearConfirmedCamera(sql, userId, Date.now())

    const ended = serializeCameraMessage(CameraMessageKind.CameraEnded, { userId, reason })

    for (const target of [userId, opponentId]) {
      if (target !== null) {
        broadcast(this.socketsForUser(target), ended)
      }
    }

    this.sendPresence(this.playerSockets())
    this.scheduleCameraLimitDeadline()
  }

  /** Clears camera state, closes camera sockets, and notifies peers once the match is not active+sync. */
  private cleanupCameraIfInactive(state: PublicMatchState): void {
    if (state.status === MatchStatus.Active && state.playMode === PlayMode.Synchronous) {
      return
    }

    const sql = this.ctx.storage.sql
    const cameraSockets = this.cameraSockets()

    if (!hasCameraData(sql) && cameraSockets.length === 0) {
      return
    }

    let reason = CameraEndReason.MatchNotActive

    if (TERMINAL_STATUSES.has(state.status)) {
      reason = CameraEndReason.MatchEnded
    } else if (state.playMode === PlayMode.Asynchronous) {
      reason = CameraEndReason.PlayModeChanged
    }

    clearAllCameraData(sql)
    deleteDeadline(sql, DeadlineKind.CameraLimit)
    broadcast(
      this.ctx.getWebSockets(),
      serializeCameraMessage(CameraMessageKind.CameraEnded, { reason }),
    )

    for (const socket of cameraSockets) {
      socket.close(CAMERA_CLOSE_CODE, 'camera ended')
    }

    this.sendPresence(this.playerSockets())
  }

  private handleCameraMessage(
    socket: WebSocket,
    identity: NonNullable<ReturnType<typeof readSocketIdentity>>,
    raw: Record<string, unknown>,
  ): void {
    const sql = this.ctx.storage.sql
    const id = typeof raw.id === 'string' ? raw.id : undefined
    const message: CameraMessage | null = parseCameraMessage(raw)

    if (message === null) {
      this.sendCameraError(socket, CommandErrorCode.Invalid, 'Invalid camera message', id)
      return
    }

    if (!this.isCameraAllowed()) {
      this.sendCameraError(socket, CommandErrorCode.Invalid, 'Camera is not available', id)
      return
    }

    const userId = identity.userId

    if (findPlayer(sql, userId) === null) {
      this.sendCameraError(socket, CommandErrorCode.Unauthorized, 'Not a member of this match', id)
      return
    }

    const isSignaling =
      message.kind === CameraMessageKind.WebrtcOffer ||
      message.kind === CameraMessageKind.WebrtcAnswer ||
      message.kind === CameraMessageKind.WebrtcIce

    if (identity.role === SocketRole.Camera && !isSignaling) {
      this.sendCameraError(socket, CommandErrorCode.Forbidden, 'Camera sockets can only signal', id)
      return
    }

    switch (message.kind) {
      case CameraMessageKind.AnnounceConfirmed: {
        const announced = setConfirmedCamera(sql, userId, message.cameraId, Date.now())
        if (!announced.ok) {
          this.sendCameraError(
            socket,
            CommandErrorCode.Conflict,
            'Camera time limit reached for this match',
            id,
          )
          return
        }
        this.scheduleCameraLimitDeadline()
        this.sendPresence(this.playerSockets())
        return
      }
      case CameraMessageKind.ClearConfirmed:
        this.clearConfirmedAndNotify(userId, CameraEndReason.CameraCleared)
        return
      case CameraMessageKind.WatchStart: {
        const opponentId = this.opponentUserId(userId)

        if (opponentId === null || readConfirmedCameraId(sql, opponentId) === null) {
          this.sendCameraError(socket, CommandErrorCode.Conflict, 'Opponent has no camera', id)
          return
        }

        setViewerWatching(sql, userId, true)
        broadcast(
          this.socketsForUser(opponentId),
          serializeCameraMessage(CameraMessageKind.WatchStart, { fromUserId: userId }),
        )
        this.sendPresence(this.playerSockets())

        // Mint in the background so an immediately-following webrtc_offer is not
        // blocked behind two Cloudflare TURN round-trips (clients also HTTP-mint).
        void this.pushWatchTurnCredentials(userId, opponentId)
        return
      }
      case CameraMessageKind.WatchStop: {
        const opponentId = this.opponentUserId(userId)
        setViewerWatching(sql, userId, false)

        if (opponentId !== null) {
          broadcast(
            this.socketsForUser(opponentId),
            serializeCameraMessage(CameraMessageKind.WatchStop, { fromUserId: userId }),
          )
        }

        this.sendPresence(this.playerSockets())
        return
      }
      case CameraMessageKind.CreatePairing: {
        const pairing = createPairingToken(sql, userId, Date.now())
        socket.send(serializeCameraMessage(CameraMessageKind.PairingCreated, { ...pairing }))
        return
      }
      case CameraMessageKind.WebrtcOffer:
      case CameraMessageKind.WebrtcAnswer:
      case CameraMessageKind.WebrtcIce:
        this.routeSignaling(socket, identity, message, id)
        return
      default:
        this.sendCameraError(socket, CommandErrorCode.Invalid, 'Invalid camera message', id)
    }
  }

  private routeSignaling(
    socket: WebSocket,
    identity: NonNullable<ReturnType<typeof readSocketIdentity>>,
    message: Extract<
      CameraMessage,
      {
        kind:
          | CameraMessageKind.WebrtcOffer
          | CameraMessageKind.WebrtcAnswer
          | CameraMessageKind.WebrtcIce
      }
    >,
    id: string | undefined,
  ): void {
    const sql = this.ctx.storage.sql
    const senderId = identity.userId
    const targetId = message.targetUserId
    const opponentId = this.opponentUserId(senderId)

    // Same-player preview: match browser ↔ own linked camera (STUN only on the clients).
    const isSamePlayerPreview =
      targetId === senderId &&
      ((identity.role === SocketRole.Player && message.targetRole === SocketRole.Camera) ||
        (identity.role === SocketRole.Camera &&
          (message.targetRole === SocketRole.Player || message.targetRole === null)))

    if (!isSamePlayerPreview && (opponentId === null || targetId !== opponentId)) {
      this.sendCameraError(socket, CommandErrorCode.Forbidden, 'Target must be your opponent', id)
      return
    }

    if (!isSamePlayerPreview) {
      // Opponent path: watcherUserId identifies the watch leg; the other peer publishes.
      const watcherId = message.watcherUserId
      const publisherId =
        watcherId === senderId ? targetId : watcherId === targetId ? senderId : null

      if (
        publisherId === null ||
        !isViewerWatching(sql, watcherId) ||
        readConfirmedCameraId(sql, publisherId) === null
      ) {
        this.sendCameraError(socket, CommandErrorCode.Conflict, 'No agreed camera session', id)
        return
      }
    } else if (readConfirmedCameraId(sql, senderId) === null) {
      this.sendCameraError(socket, CommandErrorCode.Conflict, 'No confirmed camera', id)
      return
    }

    let targets: WebSocket[]

    if (message.targetRole !== null) {
      targets = this.socketsForUser(targetId, message.targetRole)
    } else if (identity.role === SocketRole.Camera) {
      // Camera sockets only talk to the owning player tab.
      targets = this.socketsForUser(targetId, SocketRole.Player)
    } else if (isSamePlayerPreview) {
      targets = this.socketsForUser(targetId, SocketRole.Camera)
    } else {
      // Opponent watch: fan out to the match tab AND any linked camera phone.
      // Preferring only the camera socket dropped offers when a stale/linked
      // socket existed, leaving the viewer stuck on have-local-offer.
      const playerSockets = this.socketsForUser(targetId, SocketRole.Player)
      const cameraSockets = this.socketsForUser(targetId, SocketRole.Camera)
      targets = [...playerSockets, ...cameraSockets]
    }

    if (targets.length === 0) {
      this.sendCameraError(socket, CommandErrorCode.Conflict, 'Peer is not connected', id)
      return
    }

    const payload =
      message.kind === CameraMessageKind.WebrtcIce
        ? { candidate: message.candidate, watcherUserId: message.watcherUserId }
        : { sdp: message.sdp, watcherUserId: message.watcherUserId }

    broadcast(
      targets,
      serializeCameraMessage(message.kind, {
        fromUserId: senderId,
        fromRole: identity.role,
        ...payload,
      }),
    )
  }

  private closeSocketsForUser(userId: string): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (readSocketIdentity(socket)?.userId === userId) {
        socket.close(4000, 'left')
      }
    }
  }

  private async finishMutation(options: { publishIndex?: boolean } = {}): Promise<CommandResult> {
    const state = loadPublicMatchState(this.ctx.storage.sql)

    if (state === null) {
      return commandFailure(CommandErrorCode.NotFound, 'Match not found')
    }

    await this.afterPersist(options)

    return commandSuccess(state)
  }

  private setPlayerConnected(userId: string, connected: boolean): void {
    const now = Date.now()
    this.ctx.storage.sql.exec(
      `
        UPDATE match_players
        SET connected = ?, last_seen_at = ?
        WHERE user_id = ?
      `,
      connected ? 1 : 0,
      now,
      userId,
    )
    this.ctx.storage.sql.exec('UPDATE match_state SET updated_at = ?, version = version + 1', now)
  }

  private scheduleIndexSyncRetry(now: number): void {
    const sql = this.ctx.storage.sql
    const retryCount = bumpIndexSyncRetry(sql)
    upsertDeadline(sql, DeadlineKind.IndexSyncRetry, now + computeIndexSyncRetryDelayMs(retryCount))
  }

  private async publishIndexAndHandleResult(state: PublicMatchState): Promise<void> {
    const sql = this.ctx.storage.sql

    try {
      await publishMatchIndex(this.env, state)
      clearIndexSyncPending(sql, state.version)

      const pending = hasIndexSyncPending(sql)
      const currentState = loadPublicMatchState(sql)

      if (!pending) {
        deleteDeadline(sql, DeadlineKind.IndexSyncRetry)
      }

      if (currentState !== null && TERMINAL_STATUSES.has(currentState.status) && !pending) {
        await this.ctx.storage.deleteAlarm()
      } else {
        await scheduleEarliestAlarm(this.ctx)
      }
    } catch {
      if (hasIndexSyncPending(sql)) {
        this.scheduleIndexSyncRetry(Date.now())
      }
      await scheduleEarliestAlarm(this.ctx)
    }
  }

  private async afterPersist(options: { publishIndex?: boolean } = {}): Promise<void> {
    const sql = this.ctx.storage.sql
    const state = loadPublicMatchState(sql)
    const publishIndex = options.publishIndex !== false

    if (state !== null) {
      this.cleanupCameraIfInactive(state)
      broadcast(this.playerSockets(), serializeStateMessage(state))
      broadcast(
        this.cameraSockets(),
        serializeCameraMessage(CameraMessageKind.TurnUpdate, {
          activePlayerId: state.activePlayerId,
          matchStatus: state.status,
          playMode: state.playMode,
        }),
      )

      if (publishIndex) {
        markIndexSyncPending(sql, state.version)
        this.ctx.waitUntil(this.publishIndexAndHandleResult(state))
      }
    }

    if (state !== null && TERMINAL_STATUSES.has(state.status)) {
      for (const socket of this.ctx.getWebSockets()) {
        socket.close(1000, 'match ended')
      }

      if (hasIndexSyncPending(sql)) {
        await scheduleEarliestAlarm(this.ctx)
      } else {
        await this.ctx.storage.deleteAlarm()
      }
      return
    }

    await scheduleEarliestAlarm(this.ctx)
  }
}
