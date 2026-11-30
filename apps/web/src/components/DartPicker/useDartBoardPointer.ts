import { useCallback, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useSettings } from '../../hooks/settingsContext'
import type { ArmedMultiplier } from '../../lib/dartKeyboardInput'
import { getActiveBoardMultiplier } from '../../lib/dartKeyboardInput'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { resolveBoardHoverTarget } from './boardHover'
import { DARTBOARD_CENTER } from './dartboardLayout'
import type { CenterZone } from './dartboardLayout'
import { resolveCenterDragRelease } from './centerDragGesture'
import { resolveRingDragRelease } from './ringDragGesture'
import type { SwipeTrailPoint } from './visitOutcomeSwipe/buildVisitOutcomeSwipeTrail'

export interface UseDartBoardPointerOptions {
  recordNumber: (value: number, multiplier: DartMultiplier) => void
  armedMultiplier: ArmedMultiplier
  setArmedMultiplier: (multiplier: ArmedMultiplier) => void
  inputDisabled?: boolean
}

export interface RingZoomState {
  scale: number
  originX: number
  originY: number
}

/** Scale applied to the board while a ring aim gesture is held. */
export const RING_AIM_ZOOM_SCALE = 1.35

const IDLE_RING_ZOOM: RingZoomState = {
  scale: 1,
  originX: DARTBOARD_CENTER,
  originY: DARTBOARD_CENTER,
}

const centerZoneToMultiplier = (zone: CenterZone): DartMultiplier =>
  zone === 'double' ? DartMultiplier.Double : DartMultiplier.Triple

const prefersHover = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

const toActiveMultiplier = (
  multiplier: DartMultiplier | ArmedMultiplier | null,
): DartMultiplier.Double | DartMultiplier.Triple | null => {
  if (multiplier === DartMultiplier.Double || multiplier === DartMultiplier.Triple) {
    return multiplier
  }

  return null
}

export const useDartBoardPointer = ({
  recordNumber,
  armedMultiplier,
  setArmedMultiplier,
  inputDisabled = false,
}: UseDartBoardPointerOptions) => {
  const { enableInputSwiping } = useSettings()
  const svgRef = useRef<SVGSVGElement>(null)
  const [heldMultiplier, setHeldMultiplier] = useState<DartMultiplier | null>(null)
  const [hoveredNumber, setHoveredNumber] = useState<number | null>(null)
  const [hoveredCenterZone, setHoveredCenterZone] = useState<CenterZone | null>(null)
  const [activeCenterZone, setActiveCenterZone] = useState<CenterZone | null>(null)
  const [swipeTrailStart, setSwipeTrailStart] = useState<SwipeTrailPoint | null>(null)
  const [swipeTrailFinger, setSwipeTrailFinger] = useState<SwipeTrailPoint | null>(null)
  const [ringZoom, setRingZoom] = useState<RingZoomState>(IDLE_RING_ZOOM)
  const centerDragRef = useRef<{ zone: CenterZone; armedBefore: ArmedMultiplier } | null>(null)
  const ringDragRef = useRef<{ armedMultiplier: ArmedMultiplier } | null>(null)

  const getSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current

    if (svg === null) {
      return null
    }

    const point = svg.createSVGPoint()
    point.x = clientX
    point.y = clientY

    const transformed = point.matrixTransform(svg.getScreenCTM()?.inverse())

    return {
      x: transformed.x,
      y: transformed.y,
    }
  }, [])

  const clearCenterDragState = useCallback(() => {
    centerDragRef.current = null
    setHeldMultiplier(null)
    setActiveCenterZone(null)
    setHoveredNumber(null)
    setHoveredCenterZone(null)
    setSwipeTrailStart(null)
    setSwipeTrailFinger(null)
  }, [])

  const clearRingDragState = useCallback(() => {
    ringDragRef.current = null
    setHoveredNumber(null)
    setHoveredCenterZone(null)
    setRingZoom((current) => ({ ...current, scale: 1 }))
  }, [])

  const releasePointerCapture = useCallback((event: PointerEvent<SVGSVGElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])

  const handleNumberPointerDown = useCallback(
    (number: number, event: PointerEvent<SVGPathElement>) => {
      if (inputDisabled || centerDragRef.current !== null) {
        return
      }

      const point = getSvgPoint(event.clientX, event.clientY)
      svgRef.current?.setPointerCapture(event.pointerId)
      ringDragRef.current = { armedMultiplier }
      setHoveredNumber(number)
      setHoveredCenterZone(null)

      if (point !== null) {
        setRingZoom({
          scale: RING_AIM_ZOOM_SCALE,
          originX: point.x,
          originY: point.y,
        })
      }
    },
    [armedMultiplier, getSvgPoint, inputDisabled],
  )

  const handleNumberHover = useCallback((number: number | null) => {
    if (!prefersHover() || ringDragRef.current !== null || centerDragRef.current !== null) {
      return
    }

    setHoveredNumber(number)

    if (number !== null) {
      setHoveredCenterZone(null)
    }
  }, [])

  const handleCenterHover = useCallback((zone: CenterZone | null) => {
    if (!prefersHover() || ringDragRef.current !== null || centerDragRef.current !== null) {
      return
    }

    setHoveredCenterZone(zone)

    if (zone !== null) {
      setHoveredNumber(null)
    }
  }, [])

  const handleCenterPointerDown = useCallback(
    (zone: CenterZone, event: PointerEvent<SVGPathElement>) => {
      if (inputDisabled || ringDragRef.current !== null) {
        return
      }

      svgRef.current?.setPointerCapture(event.pointerId)
      centerDragRef.current = { zone, armedBefore: armedMultiplier }
      setHeldMultiplier(centerZoneToMultiplier(zone))
      setActiveCenterZone(zone)
      setHoveredNumber(null)

      if (enableInputSwiping) {
        const point = getSvgPoint(event.clientX, event.clientY)
        if (point !== null) {
          setSwipeTrailStart(point)
          setSwipeTrailFinger(point)
        }
      }
    },
    [armedMultiplier, enableInputSwiping, getSvgPoint, inputDisabled],
  )

  const handlePointerMove = useCallback(
    (event: PointerEvent<SVGSVGElement>) => {
      const point = getSvgPoint(event.clientX, event.clientY)

      if (point === null) {
        return
      }

      if (ringDragRef.current !== null) {
        const target = resolveBoardHoverTarget(point.x, point.y)
        setHoveredNumber(target.number)
        return
      }

      if (!enableInputSwiping || centerDragRef.current === null) {
        return
      }

      setSwipeTrailFinger(point)
      const target = resolveBoardHoverTarget(point.x, point.y)
      setHoveredNumber(target.number)
      setActiveCenterZone(target.centerZone ?? centerDragRef.current.zone)
    },
    [enableInputSwiping, getSvgPoint],
  )

  const handlePointerUp = useCallback(
    (event: PointerEvent<SVGSVGElement>) => {
      const ringDrag = ringDragRef.current

      if (ringDrag !== null) {
        releasePointerCapture(event)

        const point = getSvgPoint(event.clientX, event.clientY)
        const release =
          point === null
            ? { number: null }
            : { number: resolveBoardHoverTarget(point.x, point.y).number }

        const action = resolveRingDragRelease(release, ringDrag.armedMultiplier)

        if (action.type === 'recordNumber') {
          recordNumber(action.value, action.multiplier)
          setArmedMultiplier(DartMultiplier.Single)
        }

        clearRingDragState()
        return
      }

      const drag = centerDragRef.current

      if (drag === null) {
        return
      }

      releasePointerCapture(event)

      const point = getSvgPoint(event.clientX, event.clientY)
      const release =
        !enableInputSwiping || point === null
          ? { number: null, centerZone: drag.zone }
          : resolveBoardHoverTarget(point.x, point.y)

      for (const action of resolveCenterDragRelease(drag.zone, release, drag.armedBefore)) {
        if (action.type === 'recordNumber') {
          recordNumber(action.value, action.multiplier)
        } else {
          setArmedMultiplier(action.multiplier)
        }
      }

      clearCenterDragState()
    },
    [
      clearCenterDragState,
      clearRingDragState,
      enableInputSwiping,
      getSvgPoint,
      recordNumber,
      releasePointerCapture,
      setArmedMultiplier,
    ],
  )

  const handlePointerLeave = useCallback(() => {
    if (centerDragRef.current === null && ringDragRef.current === null) {
      setHoveredNumber(null)
      setHoveredCenterZone(null)
      setActiveCenterZone(null)
    }
  }, [])

  return {
    svgRef,
    activeMultiplier: toActiveMultiplier(
      heldMultiplier ?? getActiveBoardMultiplier(armedMultiplier),
    ),
    hoveredNumber,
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
  }
}
