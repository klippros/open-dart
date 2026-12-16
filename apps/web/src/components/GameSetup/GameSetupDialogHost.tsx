import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { GameSetupId, parseGameSetupId, PLAY_SETUP_QUERY_KEY } from '../../lib/routing/playSetup'
import { AroundTheClockSetupDialog } from './AroundTheClockSetupDialog'
import { BigNumbersSetupDialog } from './BigNumbersSetupDialog'
import { Bob27SetupDialog } from './Bob27SetupDialog'
import { BullRunSetupDialog } from './BullRunSetupDialog'
import { ClaimTheBoardSetupDialog } from './ClaimTheBoardSetupDialog'
import { HunterSetupDialog } from './HunterSetupDialog'
import { JdcChallengeSetupDialog } from './JdcChallengeSetupDialog'
import { NinetyNineDartsSetupDialog } from './NinetyNineDartsSetupDialog'
import { OneTwentyOneSetupDialog } from './OneTwentyOneSetupDialog'
import { TenUpOneDownSetupDialog } from './TenUpOneDownSetupDialog'
import { X01SetupDialog } from './X01SetupDialog'

/**
 * Hosts modular game-setup dialogs driven by `/play?setup=…`.
 * Other pages can open the same dialogs by navigating to that query, or by
 * rendering individual `*SetupDialog` components with local open state.
 */
export const GameSetupDialogHost = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const setupId = parseGameSetupId(searchParams.get(PLAY_SETUP_QUERY_KEY))

  const closeSetup = useCallback(() => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete(PLAY_SETUP_QUERY_KEY)
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        closeSetup()
      }
    },
    [closeSetup],
  )

  if (setupId === null) {
    return null
  }

  switch (setupId) {
    case GameSetupId.X01:
      return <X01SetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.CustomX01:
      return <X01SetupDialog open startOnRules onOpenChange={handleOpenChange} />
    case GameSetupId.ClaimTheBoard:
      return <ClaimTheBoardSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.Hunter:
      return <HunterSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.BullRun:
      return <BullRunSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.AroundTheClock:
      return <AroundTheClockSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.NinetyNineDarts:
      return <NinetyNineDartsSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.BigNumbers:
      return <BigNumbersSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.Bob27:
      return <Bob27SetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.OneTwentyOne:
      return <OneTwentyOneSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.TenUpOneDown:
      return <TenUpOneDownSetupDialog open onOpenChange={handleOpenChange} />
    case GameSetupId.JdcChallenge:
      return <JdcChallengeSetupDialog open onOpenChange={handleOpenChange} />
    default:
      return null
  }
}
