import type { PointerEvent } from 'react'
import { lightenHex } from '../../lib/color/lightenHex'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { getCenterDividerLine, DARTBOARD_DIVIDER } from './dartboardBorders'
import {
  DARTBOARD_CENTER,
  DARTBOARD_CENTER_RADIUS,
  DARTBOARD_COLORS,
  DARTBOARD_FONT_FAMILY,
  DARTBOARD_INNER_RADIUS,
  DARTBOARD_NUMBERS,
  DARTBOARD_NUMBER_LABEL_RADIUS,
  DARTBOARD_OUTER_RADIUS,
  DARTBOARD_SEGMENT_ROTATION,
  DARTBOARD_TEXT_CLASS,
  describeRingSegment,
  getSegmentAngles,
  polarToCartesian,
} from './dartboardLayout'
import type { CenterZone } from './dartboardLayout'

export interface DartBoardGraphicProps {
  hoveredNumber: number | null
  hoveredCenterZone: CenterZone | null
  activeCenterZone: CenterZone | null
  activeMultiplier: DartMultiplier.Double | DartMultiplier.Triple | null
  inputDisabled?: boolean
  onNumberPointerDown: (number: number, event: PointerEvent<SVGPathElement>) => void
  onCenterPointerDown: (zone: CenterZone, event: PointerEvent<SVGPathElement>) => void
  onNumberHover: (number: number | null) => void
  onCenterHover: (zone: CenterZone | null) => void
}

const describeCenterHalf = (sweep: 0 | 1): string =>
  `M ${DARTBOARD_CENTER} ${DARTBOARD_CENTER - DARTBOARD_CENTER_RADIUS} A ${DARTBOARD_CENTER_RADIUS} ${DARTBOARD_CENTER_RADIUS} 0 0 ${sweep} ${DARTBOARD_CENTER} ${DARTBOARD_CENTER + DARTBOARD_CENTER_RADIUS} Z`

const SEGMENT_HOVER_FILL = lightenHex(DARTBOARD_COLORS.segmentLight)
/** Enlarge the aimed segment in place; board zoom level stays unchanged. */
const SEGMENT_EMPHASIS_SCALE = 1.22
const SEGMENT_MID_RADIUS = (DARTBOARD_INNER_RADIUS + DARTBOARD_OUTER_RADIUS) / 2
const SEGMENT_LABEL_FONT_SIZE = 22
const SEGMENT_LABEL_EMPHASIS_FONT_SIZE = 26

const getCenterHalfFill = (
  zone: CenterZone,
  hoveredCenterZone: CenterZone | null,
  activeCenterZone: CenterZone | null,
  activeMultiplier: DartMultiplier.Double | DartMultiplier.Triple | null,
): string => {
  const isHighlighted =
    hoveredCenterZone === zone ||
    activeCenterZone === zone ||
    (zone === 'double' && activeMultiplier === DartMultiplier.Double) ||
    (zone === 'triple' && activeMultiplier === DartMultiplier.Triple)

  return isHighlighted ? lightenHex(DARTBOARD_COLORS.centerRed) : DARTBOARD_COLORS.centerRed
}

const boardTextProps = {
  className: DARTBOARD_TEXT_CLASS,
  fill: DARTBOARD_COLORS.segmentText,
  fontFamily: DARTBOARD_FONT_FAMILY,
  fontWeight: 900,
  textAnchor: 'middle' as const,
  dominantBaseline: 'middle' as const,
  pointerEvents: 'none' as const,
}

interface BoardLabelProps {
  x: number
  y: number
  fontSize: number
  children: string | number
}

const BoardLabel = ({ x, y, fontSize, children }: BoardLabelProps) => (
  <text
    x={x}
    y={y}
    fontSize={fontSize}
    className={boardTextProps.className}
    fill={boardTextProps.fill}
    fontFamily={boardTextProps.fontFamily}
    fontWeight={boardTextProps.fontWeight}
    textAnchor={boardTextProps.textAnchor}
    dominantBaseline={boardTextProps.dominantBaseline}
    pointerEvents={boardTextProps.pointerEvents}
  >
    {children}
  </text>
)

const BoardDividerLine = ({
  line,
}: {
  line: { x1: number; y1: number; x2: number; y2: number }
}) => (
  <line
    x1={line.x1}
    y1={line.y1}
    x2={line.x2}
    y2={line.y2}
    stroke={DARTBOARD_DIVIDER.stroke}
    strokeWidth={DARTBOARD_DIVIDER.strokeWidth}
    pointerEvents="none"
  />
)

const EmphasizedNumberSegment = ({ number }: { number: number }) => {
  const index = DARTBOARD_NUMBERS.findIndex((entry) => entry === number)

  if (index < 0) {
    return null
  }

  const { start, end, mid } = getSegmentAngles(index)
  const scaleOrigin = polarToCartesian(DARTBOARD_CENTER, DARTBOARD_CENTER, SEGMENT_MID_RADIUS, mid)
  const labelPosition = polarToCartesian(
    DARTBOARD_CENTER,
    DARTBOARD_CENTER,
    DARTBOARD_NUMBER_LABEL_RADIUS,
    mid,
  )

  return (
    <g
      transform={`translate(${scaleOrigin.x} ${scaleOrigin.y}) scale(${SEGMENT_EMPHASIS_SCALE}) translate(${-scaleOrigin.x} ${-scaleOrigin.y})`}
      pointerEvents="none"
    >
      <path
        d={describeRingSegment(
          DARTBOARD_CENTER,
          DARTBOARD_CENTER,
          DARTBOARD_INNER_RADIUS,
          DARTBOARD_OUTER_RADIUS,
          start,
          end,
        )}
        fill={SEGMENT_HOVER_FILL}
      />
      <BoardLabel
        x={labelPosition.x}
        y={labelPosition.y}
        fontSize={SEGMENT_LABEL_EMPHASIS_FONT_SIZE}
      >
        {number}
      </BoardLabel>
    </g>
  )
}

export const DartBoardGraphic = ({
  hoveredNumber,
  hoveredCenterZone,
  activeCenterZone,
  activeMultiplier,
  inputDisabled = false,
  onNumberPointerDown,
  onCenterPointerDown,
  onNumberHover,
  onCenterHover,
}: DartBoardGraphicProps) => (
  <>
    <defs>
      <style>
        {`
          .${DARTBOARD_TEXT_CLASS} {
            font-family: 'Archivo Black', sans-serif;
            font-weight: 900;
          }
        `}
      </style>
    </defs>

    <g
      transform={`rotate(${DARTBOARD_SEGMENT_ROTATION}, ${DARTBOARD_CENTER}, ${DARTBOARD_CENTER})`}
    >
      {DARTBOARD_NUMBERS.map((number, index) => {
        const { start, end, mid } = getSegmentAngles(index)
        const isHovered = hoveredNumber === number
        const fill = index % 2 === 0 ? DARTBOARD_COLORS.segmentDark : DARTBOARD_COLORS.segmentLight
        const labelPosition = polarToCartesian(
          DARTBOARD_CENTER,
          DARTBOARD_CENTER,
          DARTBOARD_NUMBER_LABEL_RADIUS,
          mid,
        )

        return (
          <g key={number}>
            <path
              d={describeRingSegment(
                DARTBOARD_CENTER,
                DARTBOARD_CENTER,
                DARTBOARD_INNER_RADIUS,
                DARTBOARD_OUTER_RADIUS,
                start,
                end,
              )}
              fill={isHovered ? SEGMENT_HOVER_FILL : fill}
              style={{ cursor: inputDisabled ? 'default' : 'pointer' }}
              onPointerDown={(event) => {
                onNumberPointerDown(number, event)
              }}
              onMouseEnter={() => {
                onNumberHover(number)
              }}
              onMouseLeave={() => {
                onNumberHover(null)
              }}
            />
            {isHovered ? null : (
              <BoardLabel
                x={labelPosition.x}
                y={labelPosition.y}
                fontSize={SEGMENT_LABEL_FONT_SIZE}
              >
                {number}
              </BoardLabel>
            )}
          </g>
        )
      })}
      {hoveredNumber === null ? null : <EmphasizedNumberSegment number={hoveredNumber} />}
    </g>

    <path
      d={describeCenterHalf(0)}
      fill={getCenterHalfFill('double', hoveredCenterZone, activeCenterZone, activeMultiplier)}
      style={{ pointerEvents: 'none' }}
    />
    <path
      d={describeCenterHalf(1)}
      fill={getCenterHalfFill('triple', hoveredCenterZone, activeCenterZone, activeMultiplier)}
      style={{ pointerEvents: 'none' }}
    />

    <BoardDividerLine line={getCenterDividerLine()} />

    <path
      d={describeCenterHalf(0)}
      fill="transparent"
      aria-label="Double"
      style={{ cursor: inputDisabled ? 'default' : 'pointer' }}
      onPointerDown={(event) => {
        onCenterPointerDown('double', event)
      }}
      onMouseEnter={() => {
        onCenterHover('double')
      }}
      onMouseLeave={() => {
        onCenterHover(null)
      }}
    />
    <path
      d={describeCenterHalf(1)}
      fill="transparent"
      aria-label="Treble"
      style={{ cursor: inputDisabled ? 'default' : 'pointer' }}
      onPointerDown={(event) => {
        onCenterPointerDown('triple', event)
      }}
      onMouseEnter={() => {
        onCenterHover('triple')
      }}
      onMouseLeave={() => {
        onCenterHover(null)
      }}
    />

    <BoardLabel x={DARTBOARD_CENTER - 32} y={DARTBOARD_CENTER} fontSize={16}>
      D
    </BoardLabel>
    <BoardLabel x={DARTBOARD_CENTER + 32} y={DARTBOARD_CENTER} fontSize={16}>
      T
    </BoardLabel>
  </>
)
