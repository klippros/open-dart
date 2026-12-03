export const TURN_TIMER_PATH_LENGTH = 1000

/**
 * Builds a clockwise rounded-rectangle SVG path starting at the top-center
 * so stroke-dashoffset animations deplete smoothly from 12 o'clock.
 */
export const buildRoundedRectOutlinePath = (
  width: number,
  height: number,
  borderRadius: number,
  strokeInset: number,
): string => {
  const left = strokeInset
  const top = strokeInset
  const right = width - strokeInset
  const bottom = height - strokeInset
  const innerWidth = right - left
  const innerHeight = bottom - top

  if (innerWidth <= 0 || innerHeight <= 0) {
    return ''
  }

  const radius = Math.max(0, Math.min(borderRadius - strokeInset, innerWidth / 2, innerHeight / 2))
  const centerX = width / 2

  return [
    `M ${centerX} ${top}`,
    `L ${right - radius} ${top}`,
    `A ${radius} ${radius} 0 0 1 ${right} ${top + radius}`,
    `L ${right} ${bottom - radius}`,
    `A ${radius} ${radius} 0 0 1 ${right - radius} ${bottom}`,
    `L ${left + radius} ${bottom}`,
    `A ${radius} ${radius} 0 0 1 ${left} ${bottom - radius}`,
    `L ${left} ${top + radius}`,
    `A ${radius} ${radius} 0 0 1 ${left + radius} ${top}`,
    'Z',
  ].join(' ')
}
