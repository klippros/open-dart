import { Button, Heading, Stack, Text } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import { Link as RouterLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ContentContainer } from '../components/ContentContainer'
import { MatchCameraMenuContent } from '../components/MatchCamera/MatchCameraMenuContent'
import { MatchConnectionNotice } from '../components/MatchConnectionNotice/MatchConnectionNotice'
import { useAuth } from '../hooks/authContext'
import { useMatchCamera } from '../hooks/matchCameraContext'
import {
  OnlineMatchConnectionStatus,
  useOnlineMatchConnection,
} from '../hooks/useOnlineMatchConnection'
import { buildMatchPath } from '../lib/matchServer/api'
import { isOnlineMatchesEnabled } from '../lib/matchServer/config'
import { MatchStatus, PlayMode } from '../lib/matchServer/types'
import { AuthStatus } from '../types/auth'

export const OnlineMatchCameraPage = () => {
  const { id: matchId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { authStatus, user } = useAuth()
  const connection = useOnlineMatchConnection(
    authStatus === AuthStatus.Authenticated ? matchId : undefined,
  )
  const { available, bindMatchSession, clearConfirmed, menuOpen, setMenuOpen } = useMatchCamera()
  const bindMatchSessionRef = useRef(bindMatchSession)
  const clearConfirmedRef = useRef(clearConfirmed)
  bindMatchSessionRef.current = bindMatchSession
  clearConfirmedRef.current = clearConfirmed

  const {
    state,
    status,
    error,
    sendCameraMessage,
    cameraSignalEpoch,
    takeCameraSignals,
    reconnect,
  } = connection

  const cameraReady =
    state !== null &&
    state.status === MatchStatus.Active &&
    state.playMode === PlayMode.Synchronous &&
    user !== null

  useEffect(() => {
    if (!cameraReady || state === null || user === null) {
      bindMatchSession(null)
      return () => {
        bindMatchSession(null)
      }
    }

    const opponentUserId = state.players.find((player) => player.userId !== user.id)?.userId ?? null
    const isLocalTurn =
      state.status === MatchStatus.Active &&
      !state.pendingFinalization &&
      state.activePlayerId === user.id

    bindMatchSession({
      matchId: state.matchId,
      currentUserId: user.id,
      isLocalTurn,
      opponentUserId,
      sendCameraMessage,
      cameraSignalEpoch,
      takeCameraSignals,
      matchSocketConnected: status === OnlineMatchConnectionStatus.Connected,
      matchActive: true,
      playModeSynchronous: true,
    })

    return () => {
      // Only clear when leaving the match; message updates rebind without teardown.
    }
  }, [
    bindMatchSession,
    cameraReady,
    cameraSignalEpoch,
    sendCameraMessage,
    state,
    status,
    takeCameraSignals,
    user,
  ])

  useEffect(
    () => () => {
      // Announce while the match socket is still open. The scoring tab can keep
      // another player socket alive, so disconnect alone would leave a stale watch.
      clearConfirmedRef.current()
      bindMatchSessionRef.current(null)
    },
    [],
  )

  useEffect(() => {
    if (available && !menuOpen) {
      setMenuOpen(true)
    }
  }, [available, menuOpen, setMenuOpen])

  if (!isOnlineMatchesEnabled) {
    return <Navigate to="/" replace />
  }

  if (authStatus === AuthStatus.Loading) {
    return (
      <ContentContainer py={10}>
        <Text color="whiteAlpha.700">Loading…</Text>
      </ContentContainer>
    )
  }

  if (authStatus !== AuthStatus.Authenticated || user === null || matchId === undefined) {
    return <Navigate to="/" replace />
  }

  if (state === null) {
    return (
      <ContentContainer py={10}>
        <Stack gap={4}>
          <Text color="whiteAlpha.700">
            {status === OnlineMatchConnectionStatus.Connecting ||
            status === OnlineMatchConnectionStatus.Reconnecting
              ? 'Connecting to match…'
              : 'Loading match…'}
          </Text>
          {error !== null && (
            <Text color="red.300" fontSize="sm">
              {error}
            </Text>
          )}
          <Button variant="cancel" onClick={reconnect}>
            Retry connection
          </Button>
        </Stack>
      </ContentContainer>
    )
  }

  const matchPath = buildMatchPath(state.matchId)
  const showReconnecting =
    state.status !== MatchStatus.Completed &&
    (status === OnlineMatchConnectionStatus.Reconnecting ||
      status === OnlineMatchConnectionStatus.Connecting)

  if (state.status === MatchStatus.Waiting) {
    return (
      <>
        <MatchConnectionNotice error={error} showReconnecting={showReconnecting} />
        <ContentContainer py={10}>
          <Stack gap={4} maxW="420px" mx="auto">
            <Heading size="md" color="white">
              Match camera
            </Heading>
            <Text color="whiteAlpha.700">Camera is available once the match starts.</Text>
            <Button asChild variant="emphasis">
              <RouterLink to={matchPath}>Return to lobby</RouterLink>
            </Button>
          </Stack>
        </ContentContainer>
      </>
    )
  }

  if (state.status === MatchStatus.Cancelled) {
    return (
      <ContentContainer py={10}>
        <Stack gap={4}>
          <Text color="white">This match was cancelled.</Text>
          <Button
            variant="emphasis"
            onClick={() => {
              void navigate('/play')
            }}
          >
            Back to play
          </Button>
        </Stack>
      </ContentContainer>
    )
  }

  if (state.status === MatchStatus.Completed) {
    return (
      <ContentContainer py={10}>
        <Stack gap={4}>
          <Text color="white">This match has ended.</Text>
          <Button
            variant="emphasis"
            onClick={() => {
              void navigate('/play')
            }}
          >
            Back to play
          </Button>
        </Stack>
      </ContentContainer>
    )
  }

  if (state.playMode !== PlayMode.Synchronous) {
    return (
      <>
        <MatchConnectionNotice error={error} showReconnecting={showReconnecting} />
        <ContentContainer py={10}>
          <Stack gap={4} maxW="420px" mx="auto">
            <Heading size="md" color="white">
              Match camera
            </Heading>
            <Text color="whiteAlpha.700">Camera is not available in async play.</Text>
            <Button asChild variant="emphasis">
              <RouterLink to={matchPath}>Return to match</RouterLink>
            </Button>
          </Stack>
        </ContentContainer>
      </>
    )
  }

  return (
    <>
      <MatchConnectionNotice error={error} showReconnecting={showReconnecting} />
      <ContentContainer py={6} h="100%" overflowY="auto">
        <Stack gap={4} maxW="420px" mx="auto">
          <Heading size="md" color="white">
            Match camera
          </Heading>
          <Text fontSize="sm" color="whiteAlpha.700">
            This device provides your camera for the match. The other player can watch it on their
            turn.
          </Text>
          {available && menuOpen ? <MatchCameraMenuContent closeOnStreamChange={false} /> : null}
          <Button asChild variant="cancel">
            <RouterLink to={matchPath}>Return to match</RouterLink>
          </Button>
        </Stack>
      </ContentContainer>
    </>
  )
}
