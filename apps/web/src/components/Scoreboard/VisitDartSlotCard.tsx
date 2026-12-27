import { Box, Button, Text } from '@chakra-ui/react'
import type { MouseEvent, PointerEvent } from 'react'
import { faArrowRightLong } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { usePadClickGuard } from '../../hooks/usePadClickGuard'
import { PressScaleContent } from '../PressScaleButton/PressScaleContent'
import { usePressScale } from '../PressScaleButton/usePressScale'
import { scorePadTypeProps } from '../../scoringType'

export type VisitDartSlotCardVariant = 'thrown' | 'selectable' | 'empty' | 'used'
export type VisitDartSlotCardTone = 'neutral' | 'red' | 'green'

const ArrowMark = () => (
  <Box aria-hidden="true" w="full" color="whiteAlpha.600" lineHeight={0}>
    <FontAwesomeIcon icon={faArrowRightLong} style={{ width: '100%', height: '1.1em' }} />
  </Box>
)

const VARIANT_STYLES: Record<
  VisitDartSlotCardVariant,
  { borderColor: string; bg: string; opacity: number }
> = {
  thrown: {
    borderColor: 'whiteAlpha.500',
    bg: 'whiteAlpha.200',
    opacity: 1,
  },
  selectable: {
    borderColor: 'whiteAlpha.400',
    bg: 'whiteAlpha.100',
    opacity: 1,
  },
  used: {
    borderColor: 'whiteAlpha.300',
    bg: 'whiteAlpha.50',
    opacity: 0.6,
  },
  empty: {
    borderColor: 'whiteAlpha.200',
    bg: 'whiteAlpha.50',
    opacity: 0.35,
  },
}

const TONE_STYLES: Record<
  Exclude<VisitDartSlotCardTone, 'neutral'>,
  { borderColor: string; color: string; hoverBorderColor: string }
> = {
  red: {
    borderColor: 'red.400',
    color: 'red.200',
    hoverBorderColor: 'red.300',
  },
  green: {
    borderColor: 'green.400',
    color: 'green.200',
    hoverBorderColor: 'green.300',
  },
}

const getVariantStyles = (variant: VisitDartSlotCardVariant) => VARIANT_STYLES[variant]

export type VisitDartSlotCardSize =
  'default' | 'comfortable' | 'comfortableHalf' | 'compact' | 'fluid' | 'fluidHalf'

const SIZE_STYLES: Record<
  VisitDartSlotCardSize,
  { py: number; minH?: string; h?: string; flex?: string }
> = {
  default: { py: 4 },
  comfortable: { py: 14, minH: '13rem' },
  comfortableHalf: { py: 7, minH: '6.5rem' },
  compact: { py: 2 },
  /** Fills leftover picker height (in-game outcome grids). */
  fluid: { py: 2, h: '100%', flex: '1 1 0' },
  fluidHalf: { py: 1, h: '100%', flex: '0.5 1 0' },
}

export interface VisitDartSlotCardProps {
  label: string | null
  variant: VisitDartSlotCardVariant
  tone?: VisitDartSlotCardTone
  size?: VisitDartSlotCardSize
  showArrow?: boolean
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void
  disabled?: boolean
  ariaLabel?: string
}

export const VisitDartSlotCard = ({
  label,
  variant,
  tone = 'neutral',
  size = 'default',
  showArrow = true,
  onClick,
  onPointerDown,
  disabled = false,
  ariaLabel,
}: VisitDartSlotCardProps) => {
  const styles = getVariantStyles(variant)
  const toneStyles = tone === 'neutral' ? null : TONE_STYLES[tone]
  const isInteractive = onClick !== undefined && !disabled && variant === 'selectable'
  const sizeStyles = SIZE_STYLES[size]
  const labelColor = toneStyles?.color ?? 'white'
  const borderColor = toneStyles?.borderColor ?? styles.borderColor
  const { scale, pressTargetProps, pointerHandlers } = usePressScale({
    disabled: !isInteractive,
  })
  const clickGuard = usePadClickGuard()

  const slotContent = (
    <>
      {showArrow ? <ArrowMark /> : null}
      <Text
        mt={showArrow ? 2 : 0}
        color={labelColor}
        {...scorePadTypeProps}
        fontSize="lg"
        whiteSpace="pre-line"
      >
        {label ?? '—'}
      </Text>
    </>
  )

  const slotStyles = {
    px: 3,
    py: sizeStyles.py,
    minH: sizeStyles.minH,
    borderRadius: '14px',
    borderWidth: '1px',
    borderColor,
    bg: styles.bg,
    opacity: styles.opacity,
    textAlign: 'center' as const,
    w: 'full',
    h: sizeStyles.h ?? 'auto',
    flex: sizeStyles.flex,
    minW: 0,
    display: 'flex' as const,
    flexDirection: 'column' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    transition: 'border-color 0.15s ease, background 0.15s ease, transform 0.15s ease',
  }

  if (isInteractive) {
    return (
      <Button
        type="button"
        variant="ghost"
        onClick={(event) => {
          if (!clickGuard.acceptClick(event.detail)) {
            return
          }

          onClick?.(event)
        }}
        disabled={disabled}
        aria-label={ariaLabel}
        fontWeight="normal"
        whiteSpace="normal"
        {...pressTargetProps}
        {...slotStyles}
        {...pointerHandlers}
        onPointerDown={(event) => {
          pointerHandlers.onPointerDown(event)
          clickGuard.markPointerDown(event.button)
          onPointerDown?.(event)
        }}
        onPointerUp={(event) => {
          pointerHandlers.onPointerUp(event)
          clickGuard.finishPointer()
        }}
        onPointerCancel={(event) => {
          pointerHandlers.onPointerCancel(event)
          clickGuard.cancelPointer()
        }}
        onLostPointerCapture={(event) => {
          pointerHandlers.onLostPointerCapture(event)
        }}
        _hover={{
          borderColor: toneStyles?.hoverBorderColor ?? 'orange.300',
          bg: toneStyles === null ? 'whiteAlpha.200' : 'transparent',
          transform: 'scale(1.02)',
        }}
        _active={{ bg: 'transparent' }}
        _focusVisible={{
          outline: '2px solid',
          outlineColor: toneStyles?.hoverBorderColor ?? 'orange.300',
          outlineOffset: '2px',
        }}
      >
        <PressScaleContent scale={scale}>{slotContent}</PressScaleContent>
      </Button>
    )
  }

  return (
    <Box cursor="default" userSelect="none" {...slotStyles}>
      {slotContent}
    </Box>
  )
}
