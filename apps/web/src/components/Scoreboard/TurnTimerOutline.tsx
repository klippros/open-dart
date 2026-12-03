import { Box } from '@chakra-ui/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { computeTurnTimerTiming } from '../../lib/matchServer/syncTurnTimer'
import { buildRoundedRectOutlinePath, TURN_TIMER_PATH_LENGTH } from './turnTimerOutlinePath'

export interface TurnTimerOutlineProps {
  anchorMs: number
  durationMs: number
  borderRadius?: number
}

const OUTLINE_STROKE_WIDTH = 2
const OUTLINE_STROKE_INSET = 1

export const TurnTimerOutline = ({
  anchorMs,
  durationMs,
  borderRadius = 16,
}: TurnTimerOutlineProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [syncSnapshot, setSyncSnapshot] = useState(() => ({
    generation: 0,
    nowMs: Date.now(),
  }))

  useLayoutEffect(() => {
    const element = containerRef.current

    if (element === null) {
      return undefined
    }

    const updateSize = () => {
      const rect = element.getBoundingClientRect()
      const nextWidth = Math.round(rect.width)
      const nextHeight = Math.round(rect.height)

      setSize((current) =>
        current !== null && current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      )
    }

    updateSize()

    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }

    const observer = new ResizeObserver(updateSize)
    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setSyncSnapshot((current) => ({
          generation: current.generation + 1,
          nowMs: Date.now(),
        }))
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  const timing = computeTurnTimerTiming({ anchorMs, durationMs }, syncSnapshot.nowMs)

  const path =
    size === null
      ? ''
      : buildRoundedRectOutlinePath(size.width, size.height, borderRadius, OUTLINE_STROKE_INSET)

  return (
    <Box
      ref={containerRef}
      position="absolute"
      inset="-1px"
      pointerEvents="none"
      aria-hidden="true"
    >
      {timing.remainingMs > 0 && size !== null && path !== '' && (
        <svg
          key={`${anchorMs}-${durationMs}-${syncSnapshot.generation}`}
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          style={{ display: 'block', overflow: 'visible' }}
        >
          <path
            d={path}
            fill="none"
            strokeWidth={OUTLINE_STROKE_WIDTH}
            strokeLinecap="round"
            pathLength={TURN_TIMER_PATH_LENGTH}
            className="turn-timer-outline-stroke"
            style={{
              strokeDasharray: `${TURN_TIMER_PATH_LENGTH} ${TURN_TIMER_PATH_LENGTH}`,
              animationDuration: `${durationMs}ms`,
              animationDelay: `-${timing.elapsedMs}ms`,
            }}
          />
        </svg>
      )}
    </Box>
  )
}
