import { Grid, Stack } from '@chakra-ui/react'
import { VisitDartSlotCard } from '../Scoreboard/VisitDartSlotCard'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { usePadClickGuard } from '../../hooks/usePadClickGuard'
import { undoButtonHeight } from '../../layout'
import { scoringActionTypeProps } from '../../scoringType'
import { useUiSounds } from '../../hooks/useUiSounds'

export interface TenUpOneDownDartPickerProps {
  checkoutTarget: number
  onVisitScore: (score: number) => void
  onUndo: () => void
  inputDisabled?: boolean
  undoDisabled?: boolean
}

export const TenUpOneDownDartPicker = ({
  checkoutTarget,
  onVisitScore,
  onUndo,
  inputDisabled = false,
  undoDisabled = inputDisabled,
}: TenUpOneDownDartPickerProps) => {
  const { playHit, playMiss } = useUiSounds()
  const { markPointerDown, acceptClick } = usePadClickGuard()
  const cardVariant = inputDisabled ? 'empty' : 'selectable'

  return (
    <Stack gap={3} h="100%" minH={0} w="full">
      <Grid flex="1" minH={0} templateColumns="repeat(2, 1fr)" gap={3}>
        <VisitDartSlotCard
          label="Failed"
          variant={cardVariant}
          tone="red"
          size="fluid"
          showArrow={false}
          disabled={inputDisabled}
          ariaLabel={`Failed checkout on ${checkoutTarget}`}
          onPointerDown={
            inputDisabled
              ? undefined
              : () => {
                  markPointerDown('failed')
                }
          }
          onClick={
            inputDisabled
              ? undefined
              : (event) => {
                  if (!acceptClick('failed', event.detail)) {
                    return
                  }

                  playMiss()
                  onVisitScore(0)
                }
          }
        />
        <VisitDartSlotCard
          label="Checkout"
          variant={cardVariant}
          tone="green"
          size="fluid"
          showArrow={false}
          disabled={inputDisabled}
          ariaLabel={`Checkout ${checkoutTarget}`}
          onPointerDown={
            inputDisabled
              ? undefined
              : () => {
                  markPointerDown('checkout')
                }
          }
          onClick={
            inputDisabled
              ? undefined
              : (event) => {
                  if (!acceptClick('checkout', event.detail)) {
                    return
                  }

                  playHit()
                  onVisitScore(checkoutTarget)
                }
          }
        />
      </Grid>

      <PressScaleButton
        flexShrink={0}
        variant="cta"
        h={undoButtonHeight}
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onPointerDown={() => {
          markPointerDown('undo')
        }}
        onClick={(event) => {
          if (!acceptClick('undo', event.detail)) {
            return
          }

          onUndo()
        }}
      >
        Undo visit
      </PressScaleButton>
    </Stack>
  )
}
