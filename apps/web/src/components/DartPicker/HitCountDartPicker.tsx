import { Grid, Stack } from '@chakra-ui/react'
import { VisitDartSlotCard } from '../Scoreboard/VisitDartSlotCard'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { undoButtonHeight } from '../../layout'
import { scoringActionTypeProps } from '../../scoringType'
import { useUiSounds } from '../../hooks/useUiSounds'

export type HitCount = 0 | 1 | 2 | 3

export interface HitCountDartPickerProps {
  targetLabel: string
  onHitCount: (hitCount: HitCount) => void
  onUndo: () => void
  inputDisabled?: boolean
  undoDisabled?: boolean
}

const HIT_COUNTS: HitCount[] = [0, 1, 2, 3]

export const HitCountDartPicker = ({
  targetLabel,
  onHitCount,
  onUndo,
  inputDisabled = false,
  undoDisabled = inputDisabled,
}: HitCountDartPickerProps) => {
  const { playHit, playMiss } = useUiSounds()

  return (
    <Stack gap={3} h="100%" minH={0} w="full">
      <Grid flex="1" minH={0} templateColumns="repeat(2, 1fr)" gap={3}>
        {HIT_COUNTS.map((hitCount) => (
          <VisitDartSlotCard
            key={hitCount}
            label={String(hitCount)}
            variant={inputDisabled ? 'empty' : 'selectable'}
            tone={hitCount === 0 ? 'red' : 'green'}
            size="fluid"
            showArrow={false}
            disabled={inputDisabled}
            ariaLabel={
              hitCount === 0
                ? `No hits on ${targetLabel}`
                : `Hit ${targetLabel} ${hitCount} time${hitCount === 1 ? '' : 's'}`
            }
            onClick={
              inputDisabled
                ? undefined
                : () => {
                    if (hitCount === 0) {
                      playMiss()
                    } else {
                      playHit()
                    }
                    onHitCount(hitCount)
                  }
            }
          />
        ))}
      </Grid>

      <PressScaleButton
        flexShrink={0}
        variant="cta"
        h={undoButtonHeight}
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onClick={onUndo}
      >
        Undo visit
      </PressScaleButton>
    </Stack>
  )
}
