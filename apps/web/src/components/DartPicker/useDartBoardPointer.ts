import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useSettings } from '../../hooks/settingsContext'
import type { ArmedMultiplier } from '../../lib/dartKeyboardInput'
import { getActiveBoardMultiplier } from '../../lib/dartKeyboardInput'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { resolveBoardHoverTarget } from './boardHover'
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
  const centerDragRef = useRef<{ zone: CenterZone; armedBefore: ArmedMultiplier } | null>(null)
  const ringDragRef = useRef<{ armedMultiplier: ArmedMultiplier } | null>(null)
  const focusNumberRef = useRef<number | null>(null)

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

  const setFocusNumber = useCallback((number: number | null) => {
    focusNumberRef.current = number
    setHoveredNumber(number)
  }, [])

  const clearCenterDragState = useCallback(() => {
    centerDragRef.current = null
    setHeldMultiplier(null)
    setActiveCenterZone(null)
    focusNumberRef.current = null
    setHoveredNumber(null)
    setHoveredCenterZone(null)
    setSwipeTrailStart(null)
    setSwipeTrailFinger(null)
  }, [])

  const clearRingDragState = useCallback(() => {
    ringDragRef.current = null
    focusNumberRef.current = null
    setHoveredNumber(null)
    setHoveredCenterZone(null)
  }, [])

  useEffect(() => {
    if (!inputDisabled) {
      return
    }
    clearCenterDragState()
    clearRingDragState()
  }, [clearCenterDragState, clearRingDragState, inputDisabled])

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

      svgRef.current?.setPointerCapture(event.pointerId)
      ringDragRef.current = { armedMultiplier }
      setFocusNumber(number)
      setHoveredCenterZone(null)
    },
    [armedMultiplier, inputDisabled, setFocusNumber],
  )

  const handleNumberHover = useCallback(
    (number: number | null) => {
      if (
        inputDisabled ||
        !prefersHover() ||
        ringDragRef.current !== null ||
        centerDragRef.current !== null
      ) {
        return
      }

      setFocusNumber(number)

      if (number !== null) {
        setHoveredCenterZone(null)
      }
    },
    [inputDisabled, setFocusNumber],
  )

  const handleCenterHover = useCallback(
    (zone: CenterZone | null) => {
      if (
        inputDisabled ||
        !prefersHover() ||
        ringDragRef.current !== null ||
        centerDragRef.current !== null
      ) {
        return
      }

      setHoveredCenterZone(zone)

      if (zone !== null) {
        setFocusNumber(null)
      }
    },
    [inputDisabled, setFocusNumber],
  )

  const handleCenterPointerDown = useCallback(
    (zone: CenterZone, event: PointerEvent<SVGPathElement>) => {
      if (inputDisabled || ringDragRef.current !== null) {
        return
      }

      svgRef.current?.setPointerCapture(event.pointerId)
      centerDragRef.current = { zone, armedBefore: armedMultiplier }
      setHeldMultiplier(centerZoneToMultiplier(zone))
      setActiveCenterZone(zone)
      setFocusNumber(null)

      if (enableInputSwiping) {
        const point = getSvgPoint(event.clientX, event.clientY)
        if (point !== null) {
          setSwipeTrailStart(point)
          setSwipeTrailFinger(point)
        }
      }
    },
    [armedMultiplier, enableInputSwiping, getSvgPoint, inputDisabled, setFocusNumber],
  )

  const handlePointerMove = useCallback(
    (event: PointerEvent<SVGSVGElement>) => {
      const point = getSvgPoint(event.clientX, event.clientY)

      if (point === null) {
        return
      }

      if (ringDragRef.current !== null) {
        const target = resolveBoardHoverTarget(point.x, point.y, focusNumberRef.current)
        setFocusNumber(target.number)
        return
      }

      if (!enableInputSwiping || centerDragRef.current === null) {
        return
      }

      setSwipeTrailFinger(point)
      const target = resolveBoardHoverTarget(point.x, point.y, focusNumberRef.current)
      setFocusNumber(target.number)
      setActiveCenterZone(target.centerZone ?? centerDragRef.current.zone)
    },
    [enableInputSwiping, getSvgPoint, setFocusNumber],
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
            : {
                number: resolveBoardHoverTarget(point.x, point.y, focusNumberRef.current).number,
              }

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
          : resolveBoardHoverTarget(point.x, point.y, focusNumberRef.current)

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
      setFocusNumber(null)
      setHoveredCenterZone(null)
      setActiveCenterZone(null)
    }
  }, [setFocusNumber])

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
    handleNumberPointerDown,
    handleCenterPointerDown,
    handleNumberHover,
    handleCenterHover,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  }
}
