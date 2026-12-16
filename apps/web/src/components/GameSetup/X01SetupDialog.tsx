import { Box, Input, Stack, Text } from '@chakra-ui/react'
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  clampMaxVisits,
  formatChallengeTargetLabel,
  formatTargetThreeDartAverage,
  getMaxVisits,
  getMinVisits,
} from '@open-dart/game/game/challenge'
import { appendOpponentSetupParams, parseOpponentSetup } from '@open-dart/game/game/opponentSetup'
import type { OpponentMode, OpponentSetup } from '@open-dart/game/game/opponentSetup'
import { STARTING_PLAYER_INDEX_RANDOM } from '@open-dart/game/game/matchLegs'
import { ChallengeLegEndMode } from '@open-dart/game/types/match'
import { GameModeId } from '@open-dart/game/types/gameMode'
import type { X01Config } from '@open-dart/game/types/x01'
import {
  buildX01GameSearchParams,
  formatX01StartScore,
  parseOptionalStartScore,
  parseX01ConfigFromSearchParams,
} from '@open-dart/game/x01/x01Presets'
import { useCreateOnlineMatch } from '../../hooks/useCreateOnlineMatch'
import { requestMobileGameFullscreen } from '../../lib/fullscreen/requestMobileGameFullscreen'
import { isOnlineMatchesEnabled } from '../../lib/matchServer/config'
import {
  isOnlineCapableX01Config,
  isOnlinePlaySelected,
  ONLINE_PLAY_QUERY_KEY,
  ONLINE_PLAY_QUERY_VALUE,
  startingPlayerIndexToMatchSlot,
} from '../../lib/matchServer/onlineSetup'
import { explicitGameLaunchState, navigateToGame } from '../../lib/routing/gameNavigation'
import { ResumeOnlineMatchBanner } from '../ResumeOnlineMatchBanner/ResumeOnlineMatchBanner'
import { SignInDialog } from '../SignInDialog/SignInDialog'
import { SetupOptionCard } from '../SetupPageLayout/SetupOptionCard'
import { SetupSection } from '../SetupPageLayout/SetupSection'
import { MatchSetupLegSettings } from './MatchSetupLegSettings'
import { SetupDialogShell } from './SetupDialogShell'

const rangeInputStyle = {
  width: '100%',
  accentColor: '#f6ad55',
  cursor: 'pointer',
} as const

type MatchSetupPlayMode = OpponentMode | 'online'

enum X01SetupStep {
  Rules = 'rules',
  Match = 'match',
}

const localOpponentOptions: { value: OpponentMode; label: string; description: string }[] = [
  { value: 'solo', label: 'Solo', description: 'Play on your own' },
  { value: 'guest', label: 'Guest', description: 'Pass the device to a second player' },
  {
    value: 'challenge',
    label: 'Challenge',
    description: 'Win legs by finishing within a visit limit',
  },
]

const legEndModeOptions: {
  value: ChallengeLegEndMode
  label: string
  description: string
}[] = [
  {
    value: ChallengeLegEndMode.PlayToCheckout,
    label: 'Play to checkout',
    description: 'Keep going after the limit; the leg counts as a loss if you checkout over it',
  },
  {
    value: ChallengeLegEndMode.StopAtLimit,
    label: 'Stop at limit',
    description: 'The leg ends as soon as you use all visits without checking out',
  },
]

export interface X01SetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When true, start on the rules step (custom x01). Otherwise open match setup. */
  startOnRules?: boolean
}

export const X01SetupDialog = ({
  open,
  onOpenChange,
  startOnRules = false,
}: X01SetupDialogProps) => {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const initialConfig = useMemo(() => parseX01ConfigFromSearchParams(searchParams), [searchParams])

  const [step, setStep] = useState<X01SetupStep>(
    startOnRules ? X01SetupStep.Rules : X01SetupStep.Match,
  )
  const [x01Config, setX01Config] = useState<X01Config>(initialConfig)
  const [startScoreInput, setStartScoreInput] = useState(String(initialConfig.startScore))
  const [doubleIn, setDoubleIn] = useState(initialConfig.doubleIn)
  const [doubleOut, setDoubleOut] = useState(initialConfig.doubleOut)
  const [rulesError, setRulesError] = useState<string | null>(null)

  const onlineAvailable = isOnlineMatchesEnabled && isOnlineCapableX01Config(x01Config)
  const [playMode, setPlayMode] = useState<MatchSetupPlayMode>(() => {
    if (onlineAvailable && isOnlinePlaySelected(searchParams)) {
      return 'online'
    }

    return parseOpponentSetup(searchParams, 2, x01Config.startScore).mode
  })
  const [setup, setSetup] = useState<OpponentSetup>(() => ({
    ...parseOpponentSetup(searchParams, 2, x01Config.startScore),
    startingPlayerIndex: STARTING_PLAYER_INDEX_RANDOM,
  }))
  const {
    createLobby,
    submitting,
    error,
    signInOpen,
    setSignInOpen,
    inProgressMatch,
    dismissCancelledMatch,
    isAuthLoading,
    authReady,
    isAuthenticated,
  } = useCreateOnlineMatch()

  const modeLabel = formatX01StartScore(x01Config)
  const minVisits = getMinVisits(x01Config.startScore)
  const maxVisitsLimit = getMaxVisits()
  const maxVisits = clampMaxVisits(setup.maxVisits, x01Config.startScore)
  const isOnline = playMode === 'online' && isAuthenticated
  const blockedByExistingMatch = isOnline && inProgressMatch !== null
  const activeLocalMode: OpponentMode = isOnline
    ? 'guest'
    : playMode === 'online'
      ? 'solo'
      : playMode
  const opponentStarterLabel = isOnline
    ? 'Opponent'
    : activeLocalMode === 'guest'
      ? setup.guestName.trim() || 'Guest'
      : 'Guest'
  const legSettingsSetup: OpponentSetup = { ...setup, mode: activeLocalMode }
  const signInReturnTo = useMemo(() => {
    const params = new URLSearchParams(searchParams)
    params.set(ONLINE_PLAY_QUERY_KEY, ONLINE_PLAY_QUERY_VALUE)
    return `${location.pathname}?${params.toString()}`
  }, [location.pathname, searchParams])

  const handleContinueFromRules = () => {
    const startScore = parseOptionalStartScore(startScoreInput)

    if (startScore === null) {
      setRulesError('Enter a whole number between 2 and 999.')
      return
    }

    setX01Config({ startScore, doubleIn, doubleOut })
    setStep(X01SetupStep.Match)
  }

  const handleStart = () => {
    if (blockedByExistingMatch) {
      return
    }

    if (isOnline) {
      requestMobileGameFullscreen()
      void createLobby({
        mode: GameModeId.X01,
        legsToWin: setup.legsToWin,
        startingPlayerSlot: startingPlayerIndexToMatchSlot(setup.startingPlayerIndex),
        config: { ...x01Config },
      })
      return
    }

    const params = appendOpponentSetupParams(
      buildX01GameSearchParams(x01Config),
      { ...setup, mode: activeLocalMode },
      x01Config.startScore,
    )

    navigateToGame(navigate, `/game?${params.toString()}`, {
      state: explicitGameLaunchState(),
    })
  }

  const handleBack = () => {
    if (step === X01SetupStep.Match && startOnRules) {
      setStep(X01SetupStep.Rules)
      return
    }

    onOpenChange(false)
  }

  if (step === X01SetupStep.Rules) {
    return (
      <SetupDialogShell
        open={open}
        onOpenChange={onOpenChange}
        title="Custom x01"
        description="Pick a start score and optional double-in or straight-out rules, then choose your opponent."
        primaryLabel="Continue"
        onBack={handleBack}
        onPrimary={handleContinueFromRules}
      >
        <SetupSection title="Start score">
          <Box
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            borderRadius="lg"
            bg="whiteAlpha.50"
            px={4}
            py={4}
          >
            <Stack gap={2}>
              <Input
                value={startScoreInput}
                onChange={(event) => {
                  setStartScoreInput(event.target.value)
                  setRulesError(null)
                }}
                inputMode="numeric"
                placeholder="501"
                bg="whiteAlpha.100"
                borderColor="whiteAlpha.300"
                color="white"
              />
              {rulesError !== null ? (
                <Text color="red.300" fontSize="sm">
                  {rulesError}
                </Text>
              ) : null}
            </Stack>
          </Box>
        </SetupSection>

        <SetupSection title="Rules">
          <Stack gap={2}>
            <SetupOptionCard
              label="Double in"
              description="Require a double before scores count"
              selected={doubleIn}
              onSelect={() => {
                setDoubleIn((current) => !current)
              }}
            />
            <SetupOptionCard
              label="Double out"
              description="Must finish on a double or bull"
              selected={doubleOut}
              onSelect={() => {
                setDoubleOut((current) => !current)
              }}
            />
          </Stack>
        </SetupSection>
      </SetupDialogShell>
    )
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={`${modeLabel} match setup`}
      description="Choose who you are playing against before the leg starts."
      primaryLabel={
        isOnline ? (submitting || isAuthLoading ? 'Creating…' : 'Create lobby') : 'Start match'
      }
      primaryDisabled={blockedByExistingMatch || (isOnline && (submitting || isAuthLoading))}
      onBack={handleBack}
      onPrimary={() => {
        if (!submitting && !(isOnline && isAuthLoading) && !blockedByExistingMatch) {
          handleStart()
        }
      }}
      overlays={
        <SignInDialog
          open={signInOpen}
          onOpenChange={setSignInOpen}
          returnTo={signInReturnTo}
          title="Sign in to play online"
          description="Online matches need a signed-in account. After you sign in, you can create a lobby and invite an opponent."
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
              selected={activeLocalMode === option.value && !isOnline}
              onSelect={() => {
                setPlayMode(option.value)
                setSetup((current) => ({ ...current, mode: option.value }))
              }}
            />
          ))}
          {onlineAvailable ? (
            authReady && !isAuthenticated ? (
              <SetupOptionCard
                label="Sign in to play online"
                description="Create a match and share an invite"
                selected={false}
                showLiveIndicator
                onSelect={() => {
                  setSignInOpen(true)
                }}
              />
            ) : (
              <SetupOptionCard
                label="Online"
                description="Invite a signed-in opponent over the internet"
                selected={isOnline}
                showLiveIndicator
                onSelect={() => {
                  setPlayMode('online')
                }}
              />
            )
          ) : null}
        </Stack>
      </SetupSection>

      {blockedByExistingMatch && inProgressMatch !== null ? (
        <ResumeOnlineMatchBanner
          match={inProgressMatch}
          stacked
          onCancelled={() => {
            dismissCancelledMatch(inProgressMatch.id)
          }}
        />
      ) : null}

      {activeLocalMode === 'guest' && !isOnline ? (
        <SetupSection title="Guest name">
          <Box
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            borderRadius="lg"
            bg="whiteAlpha.50"
            px={4}
            py={4}
          >
            <Input
              value={setup.guestName}
              onChange={(event) => {
                setSetup((current) => ({ ...current, guestName: event.target.value }))
              }}
              placeholder="Guest"
              bg="whiteAlpha.100"
              borderColor="whiteAlpha.300"
              color="white"
            />
          </Box>
        </SetupSection>
      ) : null}

      {activeLocalMode === 'challenge' ? (
        <>
          <SetupSection
            title="Max visits per leg"
            description="Lower visits mean a higher average is needed. Find your level and tighten the limit as you improve."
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
                    {minVisits} visit{minVisits === 1 ? '' : 's'}
                  </Text>
                  <Text
                    color="white"
                    fontFamily="Archivo Black, sans-serif"
                    fontSize="2xl"
                    lineHeight="1"
                  >
                    {maxVisits}
                  </Text>
                  <Text color="whiteAlpha.700" fontSize="sm">
                    {maxVisitsLimit} visits
                  </Text>
                </Stack>
                <input
                  type="range"
                  min={minVisits}
                  max={maxVisitsLimit}
                  step={1}
                  value={maxVisits}
                  style={rangeInputStyle}
                  aria-label="Max visits per leg"
                  aria-valuetext={`${maxVisits} visits, requires about ${formatTargetThreeDartAverage(x01Config.startScore, maxVisits)} three dart average`}
                  onChange={(event) => {
                    setSetup((current) => ({
                      ...current,
                      maxVisits: clampMaxVisits(Number(event.target.value), x01Config.startScore),
                    }))
                  }}
                />
                <Stack gap={1}>
                  <Text fontSize="sm" color="white" lineHeight="1.55" textAlign="center">
                    Finish in {maxVisits} visit{maxVisits === 1 ? '' : 's'} (up to {maxVisits * 3}{' '}
                    darts)
                  </Text>
                  <Text fontSize="sm" color="whiteAlpha.700" lineHeight="1.55" textAlign="center">
                    Requires ~{formatTargetThreeDartAverage(x01Config.startScore, maxVisits)} 3-dart
                    average
                  </Text>
                  <Text fontSize="xs" color="whiteAlpha.600" lineHeight="1.55" textAlign="center">
                    {formatChallengeTargetLabel(x01Config.startScore, maxVisits)}
                  </Text>
                </Stack>
              </Stack>
            </Box>
          </SetupSection>

          <SetupSection title="When you miss the limit">
            <Stack gap={2}>
              {legEndModeOptions.map((option) => (
                <SetupOptionCard
                  key={option.value}
                  label={option.label}
                  description={option.description}
                  selected={setup.legEndMode === option.value}
                  onSelect={() => {
                    setSetup((current) => ({ ...current, legEndMode: option.value }))
                  }}
                />
              ))}
            </Stack>
          </SetupSection>
        </>
      ) : null}

      <MatchSetupLegSettings
        setup={legSettingsSetup}
        opponentStarterLabel={opponentStarterLabel}
        onSetupChange={setSetup}
      />

      {error !== null ? (
        <Text color="red.300" fontSize="sm">
          {error}
        </Text>
      ) : null}
    </SetupDialogShell>
  )
}
