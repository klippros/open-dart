import { Stack } from '@chakra-ui/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import type { AroundTheClockConfig } from '@open-dart/game/types/aroundTheClock'
import {
  buildAroundTheClockGamePath,
  getAroundTheClockAimModeDescription,
  getAroundTheClockAimModeLabel,
} from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import { navigateToGame } from '../../lib/routing/gameNavigation'
import { SetupOptionCard } from '../SetupPageLayout/SetupOptionCard'
import { SetupSection } from '../SetupPageLayout/SetupSection'
import { SetupDialogShell } from './SetupDialogShell'

const AIM_MODES = [
  AroundTheClockAimMode.Singles,
  AroundTheClockAimMode.Doubles,
  AroundTheClockAimMode.Trebles,
  AroundTheClockAimMode.Any,
] as const

export interface AroundTheClockSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const AroundTheClockSetupDialog = ({
  open,
  onOpenChange,
}: AroundTheClockSetupDialogProps) => {
  const navigate = useNavigate()
  const [aimMode, setAimMode] = useState<AroundTheClockAimMode>(AroundTheClockAimMode.Any)
  const [finishOnBull, setFinishOnBull] = useState(true)

  const handleStart = () => {
    const config: AroundTheClockConfig = { finishOnBull, aimMode }
    navigateToGame(navigate, buildAroundTheClockGamePath(config))
  }

  return (
    <SetupDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Around the Clock"
      description="Choose what you are aiming for on each number, then hit 1 through 20 and bull."
      primaryLabel="Start game"
      onBack={() => {
        onOpenChange(false)
      }}
      onPrimary={handleStart}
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

      <SetupSection title="Finish">
        <Stack gap={2}>
          <SetupOptionCard
            label="Finish on bull"
            description="Complete the run by hitting bull after 20"
            selected={finishOnBull}
            onSelect={() => {
              setFinishOnBull((current) => !current)
            }}
          />
        </Stack>
      </SetupSection>
    </SetupDialogShell>
  )
}
