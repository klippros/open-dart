import { Grid, Stack } from '@chakra-ui/react'
import { VisitDartSlotCard } from '../Scoreboard/VisitDartSlotCard'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { undoButtonHeight } from '../../layout'
import { scoringActionTypeProps } from '../../scoringType'
import { useUiSounds } from '../../hooks/useUiSounds'
import { getAroundTheClockConfig } from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import {
  buildDartsForMissAll,
  buildDartsForOrdinalHit,
  getAroundTheClockAvailableOrdinals,
  getAroundTheClockCurrentTargetIndex,
  getAroundTheClockDartsLeft,
  getAroundTheClockThrownSlotLabel,
} from '@open-dart/game/aroundTheClock/buildAroundTheClockDarts'
import type { AroundTheClockDartOrdinal } from '@open-dart/game/aroundTheClock/buildAroundTheClockDarts'
import { getAroundTheClockTargetAimLabel } from '@open-dart/game/aroundTheClock/aroundTheClockRules'
import type { AroundTheClockConfig } from '@open-dart/game/types/aroundTheClock'
import type { DartThrow } from '@open-dart/game/types/dart'

export interface AroundTheClockDartPickerProps {
  committedTargetIndex: number
  pendingDarts: DartThrow[]
  config: AroundTheClockConfig
  onDarts: (darts: DartThrow[]) => void
  onUndo: () => void
  inputDisabled?: boolean
  undoDisabled?: boolean
}

const ORDINAL_LABELS: Record<AroundTheClockDartOrdinal, string> = {
  1: '1st',
  2: '2nd',
  3: '3rd',
}

const SLOT_ORDINALS: AroundTheClockDartOrdinal[] = [1, 2, 3]

export const AroundTheClockDartPicker = ({
  committedTargetIndex,
  pendingDarts,
  config,
  onDarts,
  onUndo,
  inputDisabled = false,
  undoDisabled = inputDisabled,
}: AroundTheClockDartPickerProps) => {
  const { playHit, playMiss } = useUiSounds()
  const { aimMode } = getAroundTheClockConfig(config)
  const dartsLeft = getAroundTheClockDartsLeft(pendingDarts)
  const availableOrdinals = new Set(getAroundTheClockAvailableOrdinals(pendingDarts))
  const currentTargetLabel = getAroundTheClockTargetAimLabel(
    getAroundTheClockCurrentTargetIndex(committedTargetIndex, pendingDarts, aimMode),
    aimMode,
  )

  return (
    <Stack gap={3} h="100%" minH={0} w="full">
      <Grid flex="1" minH={0} templateColumns="repeat(3, 1fr)" gap={3}>
        {SLOT_ORDINALS.map((ordinal, slotIndex) => {
          const isThrown = slotIndex < pendingDarts.length
          const isSelectable = !isThrown && availableOrdinals.has(ordinal)

          if (isThrown) {
            return (
              <VisitDartSlotCard
                key={ordinal}
                label={getAroundTheClockThrownSlotLabel(
                  committedTargetIndex,
                  pendingDarts,
                  aimMode,
                  slotIndex,
                )}
                variant="thrown"
                size="fluid"
              />
            )
          }

          if (isSelectable) {
            return (
              <VisitDartSlotCard
                key={ordinal}
                label={currentTargetLabel}
                variant="selectable"
                tone="green"
                size="fluid"
                disabled={inputDisabled}
                ariaLabel={`Hit ${currentTargetLabel} on ${ORDINAL_LABELS[ordinal]} dart`}
                onClick={() => {
                  playHit()
                  onDarts(
                    buildDartsForOrdinalHit(ordinal, committedTargetIndex, pendingDarts, aimMode),
                  )
                }}
              />
            )
          }

          return <VisitDartSlotCard key={ordinal} label={null} variant="empty" size="fluid" />
        })}
      </Grid>

      <Stack flex="1" minH={0}>
        <VisitDartSlotCard
          label={dartsLeft === 1 ? 'Miss' : 'No hits'}
          variant={dartsLeft === 0 || inputDisabled ? 'empty' : 'selectable'}
          tone="red"
          size="fluid"
          disabled={inputDisabled || dartsLeft === 0}
          ariaLabel={dartsLeft === 1 ? 'Miss' : `No hits — miss ${dartsLeft} darts`}
          onClick={
            dartsLeft === 0 || inputDisabled
              ? undefined
              : () => {
                  playMiss()
                  onDarts(buildDartsForMissAll(dartsLeft))
                }
          }
        />
      </Stack>

      <PressScaleButton
        flexShrink={0}
        variant="cta"
        h={undoButtonHeight}
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onClick={onUndo}
      >
        Undo last dart
      </PressScaleButton>
    </Stack>
  )
}
