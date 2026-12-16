import { Stack, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import type { ClaimTheBoardConfig } from '@open-dart/game/types/claimTheBoard'
import { GameModeId } from '@open-dart/game/types/gameMode'
import {
  getAroundTheClockAimModeDescription,
  getAroundTheClockAimModeLabel,
} from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import { buildClaimTheBoardGamePath } from '@open-dart/game/claimTheBoard/claimTheBoardConfig'
import { resolveStartingPlayerIndex } from '@open-dart/game/game/matchLegs'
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
import { SetupGuestOnlineOpponentSection } from '../SetupPageLayout/SetupGuestOnlineOpponentSection'
import { SetupOnlineSignInDialog } from '../SetupPageLayout/SetupOnlineSignInDialog'
import { SetupOptionCard } from '../SetupPageLayout/SetupOptionCard'
import { SetupSection } from '../SetupPageLayout/SetupSection'
import { useMatchSetupSession } from '../SetupPageLayout/useMatchSetupSession'
import { SetupDialogShell } from './SetupDialogShell'

const AIM_MODES = [
  AroundTheClockAimMode.Singles,
  AroundTheClockAimMode.Doubles,
  AroundTheClockAimMode.Trebles,
  AroundTheClockAimMode.Any,
] as const

export interface ClaimTheBoardSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const ClaimTheBoardSetupDialog = ({ open, onOpenChange }: ClaimTheBoardSetupDialogProps) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [aimMode, setAimMode] = useState<AroundTheClockAimMode>(AroundTheClockAimMode.Any)
  const session = useMatchSetupSession({
    initialPlayMode:
      isOnlineMatchesEnabled && isOnlinePlaySelected(searchParams) ? 'online' : 'guest',
  })
  const showGuest = !session.isOnline
  const inProgressMatch = session.inProgressMatch

  const handleStart = () => {
    if (session.blockedByExistingMatch) {
      return
    }

    const config: ClaimTheBoardConfig = { aimMode }

    if (session.isOnline) {
      requestMobileGameFullscreen()
      void session.createLobby({
        mode: GameModeId.ClaimTheBoard,
        legsToWin: 1,
        startingPlayerSlot: startingPlayerIndexToMatchSlot(session.startingPlayerIndex),
        config,
      })
      return
    }

    const params = new URLSearchParams({
      opponent: 'guest',
      guestName: session.opponentLabel,
      starter: String(resolveStartingPlayerIndex(session.startingPlayerIndex, 2)),
      legs: '1',
    })

    navigateToGame(navigate, buildClaimTheBoardGamePath(config, params), {
      state: explicitGameLaunchState(),
    })
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Claim the Board"
      description="Share one target with your opponent. Each hit scores the segment face value (1–20), or 25 for bull — even in doubles and trebles. Highest score wins; on a tie, the player who hits the finish wins."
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
      <SetupSection title="Aim mode">
        <Stack gap={2}>
          {AIM_MODES.map((mode) => (
            <SetupOptionCard
              key={mode}
              label={getAroundTheClockAimModeLabel(mode)}
              description={getAroundTheClockAimModeDescription(mode)}
              selected={aimMode === mode}
              onSelect={() => {
                setAimMode(mode)
              }}
            />
          ))}
        </Stack>
      </SetupSection>

      <SetupGuestOnlineOpponentSection
        showGuest={showGuest}
        isOnline={session.isOnline}
        authReady={session.authReady}
        isAuthenticated={session.isAuthenticated}
        onSelectGuest={() => {
          session.setPlayMode('guest')
        }}
        onSelectOnline={() => {
          session.setPlayMode('online')
        }}
        onRequestSignIn={() => {
          session.setSignInOpen(true)
        }}
      />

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

      <SetupFirstThrowSection
        startingPlayerIndex={session.startingPlayerIndex}
        onStartingPlayerIndexChange={(value) => {
          session.setStartingPlayerIndex(value)
        }}
        primaryPlayerLabel={session.primaryPlayerLabel}
        opponentLabel={session.opponentLabel}
      />

      {session.error !== null ? (
        <Text color="red.300" fontSize="sm">
          {session.error}
        </Text>
      ) : null}
    </SetupDialogShell>
  )
}
