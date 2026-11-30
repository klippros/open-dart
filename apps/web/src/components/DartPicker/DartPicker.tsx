import { Box, Grid, Stack } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useDartKeyboard } from '../../hooks/useDartKeyboard'
import { createDartKeyboardInputState } from '../../lib/dartKeyboardInput'
import type { ArmedMultiplier } from '../../lib/dartKeyboardInput'
import { scoreInputButtonHeight } from '../../layout'
import { scoringActionTypeProps, scorePadTypeProps } from '../../scoringType'
import { createDartThrow } from '@open-dart/game/dartScoring'
import { DartMultiplier, DartSegmentType } from '@open-dart/game/types/dart'
import type { DartThrow } from '@open-dart/game/types/dart'
import { PressScaleButton } from '../PressScaleButton/PressScaleButton'
import { DartBoardGraphic } from './DartBoardGraphic'
import { DARTBOARD_VIEWBOX_SIZE } from './dartboardLayout'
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
    ringZoom,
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
  const prefersReducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const ringZoomOriginX = (ringZoom.originX / DARTBOARD_VIEWBOX_SIZE) * 100
  const ringZoomOriginY = (ringZoom.originY / DARTBOARD_VIEWBOX_SIZE) * 100

  return (
    <Stack gap={3}>
      <Box w="100%" overflow="hidden" touchAction="none" userSelect="none">
        <Box
          style={{
            transform: `scale(${ringZoom.scale})`,
            transformOrigin: `${ringZoomOriginX}% ${ringZoomOriginY}%`,
            transition: prefersReducedMotion ? 'none' : 'transform 150ms ease-out',
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${DARTBOARD_VIEWBOX_SIZE} ${DARTBOARD_VIEWBOX_SIZE}`}
            width="100%"
            display="block"
            cursor="pointer"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onPointerCancel={handlePointerUp}
            opacity={inputDisabled ? 0.85 : 1}
            aria-label="Dartboard picker"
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
      </Box>

      <Grid templateColumns="repeat(3, 1fr)" gap={2}>
        <PressScaleButton
          variant="cta"
          h={scoreInputButtonHeight}
          {...scorePadTypeProps}
          disabled={inputDisabled}
          onClick={recordBull}
          aria-label="Bull"
        >
          Bull
        </PressScaleButton>
        <PressScaleButton
          variant="cta"
          h={scoreInputButtonHeight}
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
          h={scoreInputButtonHeight}
          {...scorePadTypeProps}
          disabled={inputDisabled}
          onClick={recordMiss}
          aria-label="Miss"
        >
          Miss
        </PressScaleButton>
      </Grid>

      <PressScaleButton
        variant="cta"
        {...scoringActionTypeProps}
        disabled={undoDisabled}
        onClick={onUndo}
      >
        Undo last dart
      </PressScaleButton>
    </Stack>
  )
}
