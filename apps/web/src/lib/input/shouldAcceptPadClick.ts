/**
 * Scoring clicks must start on the control itself. A leftover click from a
 * previous gesture, or from a picker that just unmounted, has no matching
 * pointer down on this control. Keyboard and assistive activations use
 * `detail === 0`.
 */
export const shouldAcceptPadClick = (detail: number, pointerDownOnControl: boolean): boolean =>
  detail === 0 || pointerDownOnControl
