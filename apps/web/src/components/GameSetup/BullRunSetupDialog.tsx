import { Box, Stack, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { buildBullRunGamePath, getBullRunConfig } from '@open-dart/game/bullRun/bullRunConfig'
import {
  BULL_RUN_DEFAULT_TARGET_SCORE,
  BULL_RUN_TARGET_SCORE_MAX,
  BULL_RUN_TARGET_SCORE_MIN,
} from '@open-dart/game/bullRun/bullRunRules'
import { parseOpponentSetup } from '@open-dart/game/game/opponentSetup'
import type { OpponentMode } from '@open-dart/game/game/opponentSetup'
import { resolveStartingPlayerIndex } from '@open-dart/game/game/matchLegs'
import { GameModeId } from '@open-dart/game/types/gameMode'
import type { BullRunConfig } from '@open-dart/game/types/bullRun'
import { requestMobileGameFullscreen } from '../../lib/fullscreen/requestMobileGameFullscreen'
import { isOnlineMatchesEnabled } from '../../lib/matchServer/config'
import {
  isOnlinePlaySelected,
  startingPlayerIndexToMatchSlot,
} from '../../lib/matchServer/onlineSetup'
import { explicitGameLaunchState, navigateToGame } from '../../lib/routing/gameNavigation'
import { ResumeOnlineMatchBanner } from '../ResumeOnlineMatchBanner/ResumeOnlineMatchBanner'
import { SetupFirstThrowSection } from '../SetupPageLayout/SetupFirstThrowSection'
import { SetupGuestNameSection } from '../SetupPageLayout/SetupGuestNameSection'
import { SetupOnlineSignInDialog } from '../SetupPageLayout/SetupOnlineSignInDialog'
import { SetupOptionCard } from '../SetupPageLayout/SetupOptionCard'
import { SetupSection } from '../SetupPageLayout/SetupSection'
import { useMatchSetupSession } from '../SetupPageLayout/useMatchSetupSession'
import { SetupDialogShell } from './SetupDialogShell'

const rangeInputStyle = {
  width: '100%',
  accentColor: '#f6ad55',
  cursor: 'pointer',
} as const

const localOpponentOptions: { value: OpponentMode; label: string; description: string }[] = [
  { value: 'solo', label: 'Solo', description: 'Play on your own' },
  { value: 'guest', label: 'Guest', description: 'Pass the device to a second player' },
]

const resolveBullRunLocalMode = (playMode: string, isOnline: boolean): OpponentMode => {
  if (isOnline || playMode === 'online') {
    return isOnline ? 'guest' : 'solo'
  }

  return playMode === 'guest' ? 'guest' : 'solo'
}

export interface BullRunSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const BullRunSetupDialog = ({ open, onOpenChange }: BullRunSetupDialogProps) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const opponentSetup = parseOpponentSetup(searchParams, 2, 0)
  const [targetScore, setTargetScore] = useState(BULL_RUN_DEFAULT_TARGET_SCORE)
  const session = useMatchSetupSession({
    initialPlayMode:
      isOnlineMatchesEnabled && isOnlinePlaySelected(searchParams)
        ? 'online'
        : opponentSetup.mode === 'guest'
          ? 'guest'
          : 'solo',
    initialGuestName: opponentSetup.guestName,
  })

  const activeLocalMode = resolveBullRunLocalMode(session.playMode, session.isOnline)
  const showGuest = activeLocalMode === 'guest' && !session.isOnline
  const showFirstThrow = activeLocalMode === 'guest' || session.isOnline
  const inProgressMatch = session.inProgressMatch

  const handleStart = () => {
    if (session.blockedByExistingMatch) {
      return
    }

    const config: BullRunConfig = getBullRunConfig({ targetScore })

    if (session.isOnline) {
      requestMobileGameFullscreen()
      void session.createLobby({
        mode: GameModeId.BullRun,
        legsToWin: 1,
        startingPlayerSlot: startingPlayerIndexToMatchSlot(session.startingPlayerIndex),
        config,
      })
      return
    }

    if (activeLocalMode === 'solo') {
      navigateToGame(navigate, buildBullRunGamePath(config), { state: explicitGameLaunchState() })
      return
    }

    const resolvedStarter = resolveStartingPlayerIndex(session.startingPlayerIndex, 2)
    const params = new URLSearchParams({
      opponent: 'guest',
      guestName: session.opponentLabel,
      starter: String(resolvedStarter),
      legs: '1',
    })

    navigateToGame(navigate, buildBullRunGamePath(config, params), {
      state: explicitGameLaunchState(),
    })
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Bull Run"
      description="Race to a bull target. Outer bull scores 1, bullseye scores 2. First to the target wins."
      primaryLabel={session.primaryLabel}
      primaryDisabled={session.primaryDisabled}
      onBack={() => {
        onOpenChange(false)
      }}
      onPrimary={() => {
        if (session.canStart) {
          handleStart()
        }
      }}
      overlays={
        <SetupOnlineSignInDialog
          open={session.signInOpen}
          onOpenChange={(next) => {
            session.setSignInOpen(next)
          }}
          returnTo={session.signInReturnTo}
        />
      }
    >
      <SetupSection title="Opponent">
        <Stack gap={2}>
          {localOpponentOptions.map((option) => (
            <SetupOptionCard
              key={option.value}
              label={option.label}
              description={option.description}
              selected={activeLocalMode === option.value && !session.isOnline}
              onSelect={() => {
                session.setPlayMode(option.value)
              }}
            />
          ))}
          {isOnlineMatchesEnabled ? (
            session.authReady && !session.isAuthenticated ? (
              <SetupOptionCard
                label="Sign in to play online"
                description="Create a match and share an invite"
                selected={false}
                showLiveIndicator
                onSelect={() => {
                  session.setSignInOpen(true)
                }}
              />
            ) : (
              <SetupOptionCard
                label="Online"
                description="Invite a signed-in opponent over the internet"
                selected={session.isOnline}
                showLiveIndicator
                onSelect={() => {
                  session.setPlayMode('online')
                }}
              />
            )
          ) : null}
        </Stack>
      </SetupSection>

      {session.blockedByExistingMatch && inProgressMatch !== null ? (
        <ResumeOnlineMatchBanner
          match={inProgressMatch}
          stacked
          onCancelled={() => {
            session.dismissCancelledMatch(inProgressMatch.id)
          }}
        />
      ) : null}

      {showGuest ? (
        <SetupGuestNameSection
          guestName={session.guestName}
          onGuestNameChange={(value) => {
            session.setGuestName(value)
          }}
        />
      ) : null}

      <SetupSection
        title="Target"
        description="How many bull points to race to. Outer bull is 1, bullseye is 2."
      >
        <Box
          borderWidth="1px"
          borderColor="whiteAlpha.200"
          borderRadius="lg"
          bg="whiteAlpha.50"
          px={4}
          py={4}
        >
          <Stack gap={3}>
            <Stack direction="row" justify="space-between" align="center">
              <Text color="whiteAlpha.700" fontSize="sm">
                {BULL_RUN_TARGET_SCORE_MIN}
              </Text>
              <Text
                color="white"
                fontFamily="Archivo Black, sans-serif"
                fontSize="2xl"
                lineHeight="1"
              >
                {targetScore}
              </Text>
              <Text color="whiteAlpha.700" fontSize="sm">
                {BULL_RUN_TARGET_SCORE_MAX}
              </Text>
            </Stack>
            <input
              type="range"
              min={BULL_RUN_TARGET_SCORE_MIN}
              max={BULL_RUN_TARGET_SCORE_MAX}
              step={1}
              value={targetScore}
              style={rangeInputStyle}
              aria-label="Bull Run target score"
              onChange={(event) => {
                setTargetScore(Number(event.target.value))
              }}
            />
          </Stack>
        </Box>
      </SetupSection>

      {showFirstThrow ? (
        <SetupFirstThrowSection
          startingPlayerIndex={session.startingPlayerIndex}
          onStartingPlayerIndexChange={(value) => {
            session.setStartingPlayerIndex(value)
          }}
          primaryPlayerLabel={session.primaryPlayerLabel}
          opponentLabel={session.opponentLabel}
        />
      ) : null}

      {session.error !== null ? (
        <Text color="red.300" fontSize="sm">
          {session.error}
        </Text>
      ) : null}
    </SetupDialogShell>
  )
}
