import { Button } from '@chakra-ui/react'
import type { ButtonProps } from '@chakra-ui/react'
import { usePadClickGuard } from '../../hooks/usePadClickGuard'
import { PressScaleContent } from './PressScaleContent'
import { usePressScale } from './usePressScale'

export type PressScaleButtonProps = ButtonProps

/**
 * Themed button with press shrink on an inner layer. Hover enlarge comes from
 * the button recipe (whole control). Active shrink is inner-only so the hit
 * target does not move under a finger.
 */
export const PressScaleButton = ({
  children,
  disabled,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  ...props
}: PressScaleButtonProps) => {
  const { scale, pressTargetProps, pointerHandlers } = usePressScale({
    disabled: disabled === true,
  })
  const clickGuard = usePadClickGuard()

  return (
    <Button
      disabled={disabled}
      {...pressTargetProps}
      {...props}
      onPointerEnter={(event) => {
        pointerHandlers.onPointerEnter(event)
        onPointerEnter?.(event)
      }}
      onPointerLeave={(event) => {
        pointerHandlers.onPointerLeave(event)
        onPointerLeave?.(event)
      }}
      onPointerDown={(event) => {
        pointerHandlers.onPointerDown(event)
        clickGuard.markPointerDown(event.button)
        onPointerDown?.(event)
      }}
      onPointerUp={(event) => {
        pointerHandlers.onPointerUp(event)
        clickGuard.finishPointer()
        onPointerUp?.(event)
      }}
      onPointerCancel={(event) => {
        pointerHandlers.onPointerCancel(event)
        clickGuard.cancelPointer()
        onPointerCancel?.(event)
      }}
      onLostPointerCapture={(event) => {
        pointerHandlers.onLostPointerCapture(event)
        onLostPointerCapture?.(event)
      }}
      onClick={(event) => {
        if (!clickGuard.acceptClick(event.detail)) {
          return
        }

        onClick?.(event)
      }}
    >
      <PressScaleContent scale={scale}>{children}</PressScaleContent>
    </Button>
  )
}
