import { Text } from '@chakra-ui/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { HunterConfig } from '@open-dart/game/types/hunter'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { buildHunterGamePath } from '@open-dart/game/hunter/hunterConfig'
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
import { useMatchSetupSession } from '../SetupPageLayout/useMatchSetupSession'
import { SetupDialogShell } from './SetupDialogShell'

export interface HunterSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const HunterSetupDialog = ({ open, onOpenChange }: HunterSetupDialogProps) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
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

    const resolvedStarter = resolveStartingPlayerIndex(session.startingPlayerIndex, 2)
    const config: HunterConfig = { startingPlayerIndex: resolvedStarter }

    if (session.isOnline) {
      requestMobileGameFullscreen()
      void session.createLobby({
        mode: GameModeId.Hunter,
        legsToWin: 1,
        startingPlayerSlot: startingPlayerIndexToMatchSlot(session.startingPlayerIndex),
        config,
      })
      return
    }

    const params = new URLSearchParams({
      opponent: 'guest',
      guestName: session.opponentLabel,
      starter: String(resolvedStarter),
      legs: '1',
    })

    navigateToGame(navigate, buildHunterGamePath(config, params), {
      state: explicitGameLaunchState(),
    })
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Hunter"
      description="One player starts on 1, the other on 19. Hit your number — single advances one field, double two, treble three — and race clockwise around the board. Land on or pass your opponent to win."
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
        randomDescription="Coin flip who throws first (starts on 1)"
        primaryDescription={`${session.primaryPlayerLabel} throws first and starts on 1`}
        opponentDescription={`${session.opponentLabel} throws first and starts on 1`}
      />

      {session.error !== null ? (
        <Text color="red.300" fontSize="sm">
          {session.error}
        </Text>
      ) : null}
    </SetupDialogShell>
  )
}
