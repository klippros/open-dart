import { describe, expect, it } from 'vitest'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { JdcChallengeDoubleOutcome, JdcChallengePart } from '@open-dart/game/types/jdcChallenge'
import type { Visit } from '@open-dart/game/types/visit'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import { buildJdcChallengeDoubleThrow } from '@open-dart/game/jdcChallenge/buildJdcChallengeDarts'
import { getJdcChallengeDartTarget } from '@open-dart/game/jdcChallenge/jdcChallengeRules'
import { numberDart } from '@open-dart/game/testHelpers'
import { CompactVisitCardTone, getCompactVisitHistoryCards } from './compactVisitHistoryCards'

const baseVisit = (overrides: Partial<Visit> = {}): Visit => ({
  visitIndex: 0,
  playerId: 'p1',
  darts: [],
  visitScore: 60,
  scoreBefore: 501,
  scoreAfter: 441,
  bust: false,
  checkout: false,
  ...overrides,
})

describe('getCompactVisitHistoryCards', () => {
  it('shows visit score with bust as 0 in red for X01 and keeps old detail for press', () => {
    const cards = getCompactVisitHistoryCards({
      mode: GameModeId.X01,
      playerId: 'p1',
      visits: [
        baseVisit({
          visitIndex: 0,
          visitScore: 60,
          darts: [numberDart(20, DartMultiplier.Triple)],
        }),
        baseVisit({ visitIndex: 1, visitScore: 0, bust: true, scoreAfter: 441 }),
        baseVisit({ visitIndex: 2, visitScore: 40, checkout: true, scoreAfter: 0 }),
      ],
    })

    expect(cards).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '#1',
        body: '60',
        tone: CompactVisitCardTone.White,
        detail: { headline: '60', dartLine: 'T20' },
      },
      {
        id: 'visit-1',
        smallPrint: '#2',
        body: '0',
        tone: CompactVisitCardTone.Red,
        detail: { headline: 'BUST' },
      },
      {
        id: 'visit-2',
        smallPrint: '#3',
        body: '40',
        tone: CompactVisitCardTone.Green,
        detail: { headline: '40' },
      },
    ])
  })

  it('marks 121 life-lost visits red while keeping visit score', () => {
    const cards = getCompactVisitHistoryCards({
      mode: GameModeId.OneTwentyOne,
      playerId: 'p1',
      visits: [
        baseVisit({
          visitIndex: 0,
          visitScore: 45,
          scoreBefore: 121,
          scoreAfter: 120,
          metadata: { roundFailed: true },
        }),
      ],
    })

    expect(cards).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '#1',
        body: '45',
        tone: CompactVisitCardTone.Red,
        detail: { headline: '120', sublabel: 'Lost life' },
      },
    ])
  })

  it('uses target small-print without color for Bob27 and Claim the Board', () => {
    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.Bob27,
        playerId: 'p1',
        visits: [
          baseVisit({
            visitScore: 40,
            metadata: { targetLabel: 'D20', hitCount: 2 },
          }),
        ],
      }),
    ).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: 'D20',
        body: '40',
        tone: CompactVisitCardTone.White,
        detail: { headline: '40', detail: 'D20 (2 hits)' },
      },
    ])

    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.ClaimTheBoard,
        playerId: 'p1',
        visits: [
          baseVisit({
            visitScore: 0,
            metadata: { targetLabel: '20', hitCount: 0 },
          }),
        ],
      })[0]?.tone,
    ).toBe(CompactVisitCardTone.White)
  })

  it('shows 10 Up attempt target and scored value with hit/miss color', () => {
    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.TenUpOneDown,
        playerId: 'p1',
        visits: [
          baseVisit({
            visitScore: 60,
            scoreBefore: 60,
            checkout: true,
            metadata: { targetScore: 60 },
          }),
          baseVisit({
            visitIndex: 1,
            visitScore: 40,
            scoreBefore: 70,
            checkout: false,
            metadata: { targetScore: 70 },
          }),
        ],
      }),
    ).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '60',
        body: '60',
        tone: CompactVisitCardTone.Green,
      },
      {
        id: 'visit-1',
        smallPrint: '70',
        body: '40',
        tone: CompactVisitCardTone.Red,
        detail: { headline: '70', sublabel: 'Failed' },
      },
    ])
  })

  it('builds one ATC card per completed target including live pending darts', () => {
    const config = { finishOnBull: true, aimMode: AroundTheClockAimMode.Any }
    const committed = baseVisit({
      visitIndex: 0,
      scoreBefore: 0,
      darts: [numberDart(1, DartMultiplier.Single), numberDart(2, DartMultiplier.Single)],
      visitScore: 0,
      scoreAfter: 2,
    })

    const withoutPending = getCompactVisitHistoryCards({
      mode: GameModeId.AroundTheClock,
      playerId: 'p1',
      visits: [committed],
      config,
    })

    expect(withoutPending.map((card) => card.smallPrint)).toEqual(['1', '2'])
    expect(withoutPending.map((card) => card.body)).toEqual(['1', '1'])
    expect(withoutPending[0]?.detail).toEqual({ headline: '1', detail: '1 dart' })

    const withPending = getCompactVisitHistoryCards({
      mode: GameModeId.AroundTheClock,
      playerId: 'p1',
      visits: [committed],
      config,
      includePending: true,
      pendingDarts: [numberDart(3, DartMultiplier.Single)],
    })

    expect(withPending.map((card) => card.smallPrint)).toEqual(['1', '2', '3'])
    expect(withPending.at(-1)?.body).toBe('1')
  })

  it('shows ATC pending hits even when the live scoreboard target already advanced', () => {
    const config = { finishOnBull: true, aimMode: AroundTheClockAimMode.Any }

    // After dart 1 hits target 1, applyDart advances the live index to 1. Pending
    // cards must still start from the committed index (0), not that live value.
    const cards = getCompactVisitHistoryCards({
      mode: GameModeId.AroundTheClock,
      playerId: 'p1',
      visits: [],
      config,
      includePending: true,
      pendingDarts: [numberDart(1, DartMultiplier.Single), numberDart(2, DartMultiplier.Single)],
    })

    expect(cards.map((card) => card.smallPrint)).toEqual(['1', '2'])
    expect(cards.map((card) => card.body)).toEqual(['1', '1'])
  })

  it('shows Hunter advances and Bull Run hit counts without color', () => {
    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.Hunter,
        playerId: 'p1',
        visits: [baseVisit({ metadata: { advances: 4, fieldNumberAfter: 12 } })],
      }),
    ).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '#1',
        body: '4',
        tone: CompactVisitCardTone.White,
        detail: { headline: '12', detail: '4 advances' },
      },
    ])

    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.BullRun,
        playerId: 'p1',
        visits: [baseVisit({ visitScore: 3, scoreAfter: 8 })],
      })[0],
    ).toMatchObject({
      body: '3',
      tone: CompactVisitCardTone.White,
      detail: { headline: '3', detail: '8' },
    })
  })

  it('shows Big Numbers target and hits with red when not advanced', () => {
    expect(
      getCompactVisitHistoryCards({
        mode: GameModeId.BigNumbers,
        playerId: 'p1',
        visits: [
          baseVisit({
            metadata: { targetLabel: '20', hitCount: 1, advanced: false },
          }),
          baseVisit({
            visitIndex: 1,
            metadata: { targetLabel: '19', hitCount: 3, advanced: true },
          }),
        ],
      }),
    ).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '20',
        body: '1',
        tone: CompactVisitCardTone.Red,
      },
      {
        id: 'visit-1',
        smallPrint: '19',
        body: '3',
        tone: CompactVisitCardTone.White,
      },
    ])
  })

  it('uses gold for JDC Shanghai and expands doubles into per-dart cards', () => {
    const shanghai = getCompactVisitHistoryCards({
      mode: GameModeId.JdcChallenge,
      playerId: 'p1',
      visits: [
        baseVisit({
          visitIndex: 0,
          visitScore: 72,
          metadata: { part: JdcChallengePart.ShanghaiLow, isShanghai: true },
        }),
      ],
    })

    expect(shanghai).toMatchObject([
      {
        id: 'visit-0',
        smallPrint: '10',
        body: '72',
        tone: CompactVisitCardTone.Gold,
        detail: { headline: '72', showStar: true },
      },
    ])

    const doublesVisitIndex = 6
    const doubles = getCompactVisitHistoryCards({
      mode: GameModeId.JdcChallenge,
      playerId: 'p1',
      visits: [
        baseVisit({
          visitIndex: doublesVisitIndex,
          visitScore: 100,
          darts: [
            buildJdcChallengeDoubleThrow(
              JdcChallengeDoubleOutcome.Hit,
              getJdcChallengeDartTarget(doublesVisitIndex, 0),
            ),
            buildJdcChallengeDoubleThrow(
              JdcChallengeDoubleOutcome.Miss,
              getJdcChallengeDartTarget(doublesVisitIndex, 1),
            ),
            buildJdcChallengeDoubleThrow(
              JdcChallengeDoubleOutcome.Hit,
              getJdcChallengeDartTarget(doublesVisitIndex, 2),
            ),
          ],
          metadata: { part: JdcChallengePart.Doubles },
        }),
      ],
    })

    expect(doubles).toMatchObject([
      {
        id: `visit-${doublesVisitIndex}-dart-0`,
        smallPrint: 'D1',
        body: '1',
        tone: CompactVisitCardTone.Green,
        detail: { headline: 'Hit', detail: 'D1' },
      },
      {
        id: `visit-${doublesVisitIndex}-dart-1`,
        smallPrint: 'D2',
        body: '0',
        tone: CompactVisitCardTone.White,
        detail: { headline: 'Miss', detail: 'D2' },
      },
      {
        id: `visit-${doublesVisitIndex}-dart-2`,
        smallPrint: 'D3',
        body: '1',
        tone: CompactVisitCardTone.Green,
      },
    ])
  })
})
