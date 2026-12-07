import { Box, Grid, Stack } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useDartKeyboard } from '../../hooks/useDartKeyboard'
import { createDartKeyboardInputState } from '../../lib/dartKeyboardInput'
import type { ArmedMultiplier } from '../../lib/dartKeyboardInput'
import { undoButtonHeight } from '../../layout'
import { scoringActionTypeProps, scorePadTypeProps } from '../../scoringType'
import { createDartThrow } from '@open-dart/game/dartScoring'
import { DartMultiplier, DartSegmentType } from '@open-dart/game/types/dart'
import type { DartThrow } from '@open-dart/game/types/dart'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { DartBoardGraphic } from './DartBoardGraphic'
import { DARTBOARD_VIEWBOX_SIZE } from './dartboardLayout'
import { SquareBoardFrame } from './SquareBoardFrame'
import { SwipeTrailGraphic } from './SwipeTrailGraphic'
import { useDartBoardPointer } from './useDartBoardPointer'

export interface DartPickerProps {
  onDart: (dart: DartThrow) => void
  onUndo: () => void
  inputDisabled?: boolean
  undoDisabled?: boolean
}

export const DartPicker = ({
  onDart,
  onUndo,
  inputDisabled = false,
  undoDisabled = inputDisabled,
}: DartPickerProps) => {
  const [inputState, setInputState] = useState(createDartKeyboardInputState)

  const setArmedMultiplier = useCallback((armedMultiplier: ArmedMultiplier) => {
    setInputState((state) => ({
      ...state,
      armedMultiplier,
      numberBuffer: '',
    }))
  }, [])

  const { preview: keyboardPreview } = useDartKeyboard({
    inputState,
    setInputState,
    onDart,
    onUndo,
    inputDisabled,
    undoDisabled,
  })

  const recordNumber = useCallback(
    (value: number, multiplier: DartMultiplier) => {
      onDart(createDartThrow({ type: DartSegmentType.Number, value }, multiplier))
    },
    [onDart],
  )

  const recordOuterBull = useCallback(() => {
    onDart(createDartThrow({ type: DartSegmentType.OuterBull }, DartMultiplier.Single))
  }, [onDart])

  const recordBull = useCallback(() => {
    onDart(createDartThrow({ type: DartSegmentType.Bull }, DartMultiplier.Single))
  }, [onDart])

  const recordMiss = useCallback(() => {
    onDart(createDartThrow({ type: DartSegmentType.Number, value: 20 }, DartMultiplier.Miss))
  }, [onDart])

  const {
    svgRef,
    activeMultiplier: pointerActiveMultiplier,
    hoveredNumber: pointerHoveredNumber,
    hoveredCenterZone,
    activeCenterZone,
    swipeTrailStart,
    swipeTrailFinger,
    handleNumberPointerDown,
    handleCenterPointerDown,
    handleNumberHover,
    handleCenterHover,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  } = useDartBoardPointer({
    recordNumber,
    armedMultiplier: inputState.armedMultiplier,
    setArmedMultiplier,
    inputDisabled,
  })

  const hoveredNumber = keyboardPreview.highlightedNumber ?? pointerHoveredNumber
  const activeMultiplier = pointerActiveMultiplier
  const highlightOuterBull = keyboardPreview.highlightOuterBull

  return (
    <Stack gap={3} h="100%" minH={0} w="full">
      <SquareBoardFrame>
        <Box w="100%" h="100%" touchAction="none" userSelect="none">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${DARTBOARD_VIEWBOX_SIZE} ${DARTBOARD_VIEWBOX_SIZE}`}
            width="100%"
            height="100%"
            display="block"
            cursor={inputDisabled ? 'default' : 'pointer'}
            pointerEvents={inputDisabled ? 'none' : 'auto'}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onPointerCancel={handlePointerUp}
            opacity={inputDisabled ? 0.85 : 1}
            aria-label="Dartboard picker"
            aria-disabled={inputDisabled || undefined}
          >
            <DartBoardGraphic
              hoveredNumber={hoveredNumber}
              hoveredCenterZone={hoveredCenterZone}
              activeCenterZone={activeCenterZone}
              activeMultiplier={activeMultiplier}
              inputDisabled={inputDisabled}
              onNumberPointerDown={handleNumberPointerDown}
              onCenterPointerDown={handleCenterPointerDown}
              onNumberHover={handleNumberHover}
              onCenterHover={handleCenterHover}
            />
            {swipeTrailStart === null ? null : (
              <SwipeTrailGraphic nodes={[swipeTrailStart]} finger={swipeTrailFinger} />
            )}
          </svg>
        </Box>
      </SquareBoardFrame>

      <Grid flexShrink={0} templateColumns="repeat(3, 1fr)" gap={2}>
        <PressScaleButton
          variant="cta"
          h="20"
          {...scorePadTypeProps}
          disabled={inputDisabled}
          onClick={recordBull}
          aria-label="Bull"
        >
          Bull
        </PressScaleButton>
        <PressScaleButton
          variant="cta"
          h="20"
          {...scorePadTypeProps}
          disabled={inputDisabled}
          onClick={recordOuterBull}
          aria-label="25"
          borderColor={highlightOuterBull ? 'green.300' : undefined}
          bg={highlightOuterBull ? 'whiteAlpha.200' : undefined}
        >
          25
        </PressScaleButton>
        <PressScaleButton
          variant="cta"
          h="20"
          {...scorePadTypeProps}
          disabled={inputDisabled}
          onClick={recordMiss}
          aria-label="Miss"
        >
          Miss
        </PressScaleButton>
      </Grid>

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
