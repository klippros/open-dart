/**
 * Visit-pad clicks must start on the pad itself. A leftover click from the
 * dartboard (after the picker swaps) has no matching pointer down on the newly
 * mounted control. Keyboard and assistive activations use `detail === 0`.
 */
export const shouldAcceptPadClick = (detail: number, pointerDownOnControl: boolean): boolean =>
  detail === 0 || pointerDownOnControl
