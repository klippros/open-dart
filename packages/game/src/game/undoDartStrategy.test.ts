import { describe, expect, it } from 'vitest'
import { ChallengeLegEndMode } from '../types/match'
import { DartMultiplier } from '../types/dart'
import { GameModeId } from '../types/gameMode'
import { BigNumbersRequiredHits } from '../types/bigNumbers'
import { buildBigNumbersDartsForHitCount } from '../bigNumbers/buildBigNumbersDarts'
import { createGameController } from './createSession'
import { numberDart } from '../testHelpers'
import { createChallengeConfig } from './challenge'
import { createSoloHumanPlayer } from './playerFactory'
import { usesWholeVisitUndo } from './gameModeDefinitions'

describe('undoDartStrategy', () => {
  const recordVisit = (
    controller: ReturnType<typeof createGameController>,
    darts: ReturnType<typeof numberDart>[],
  ) => darts.reduce((current, dart) => current.recordDart(dart), controller)

  it('undoes the last committed dart chronologically', () => {
    const human = createSoloHumanPlayer()
    let controller = createGameController({
      mode: GameModeId.X01,
      players: [human],
    })

    controller = recordVisit(controller, [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ])
    controller = recordVisit(controller, [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ])

    expect(controller.session.visits).toHaveLength(2)

    const undone = controller.undoDart()

    expect(undone.session.visits).toHaveLength(1)
    expect(undone.pendingDarts).toHaveLength(2)
    expect(undone.scoreboard.players[0]?.primaryScore).toBe(401)
  })

  it('undoes a pending dart', () => {
    const human = createSoloHumanPlayer()
    let controller = createGameController({
      mode: GameModeId.X01,
      players: [human],
    })

    controller = controller.recordDart(numberDart(20, DartMultiplier.Single))

    expect(controller.pendingDarts).toHaveLength(1)

    const undone = controller.undoDart()

    expect(undone.pendingDarts).toHaveLength(0)
    expect(undone.scoreboard.players[0]?.primaryScore).toBe(501)
  })

  it('reverts challenge leg loss on undo', () => {
    const human = createSoloHumanPlayer()
    const challenge = createChallengeConfig(3, ChallengeLegEndMode.StopAtLimit, 501)
    let controller = createGameController({
      mode: GameModeId.X01,
      config: { startScore: 501, doubleIn: false, doubleOut: true },
      players: [human],
      matchFormat: {
        legsToWin: 3,
        startingPlayerIndex: 0,
        challenge,
      },
    })

    controller = recordVisit(controller, [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ])
    controller = recordVisit(controller, [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ])
    controller = recordVisit(controller, [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ])

    expect(controller.session.matchProgress?.legLosses).toBe(1)
    expect(controller.session.matchProgress?.currentLeg).toBe(2)

    const undone = controller.undoDart()

    expect(undone.session.matchProgress?.legLosses).toBe(0)
    expect(undone.session.matchProgress?.currentLeg).toBe(1)
  })

  it('keeps challenge losses when undoing a visit that did not finish the leg', () => {
    const human = createSoloHumanPlayer()
    const challenge = createChallengeConfig(3, ChallengeLegEndMode.StopAtLimit, 501)
    const scoringVisit = [
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Single),
    ]
    const loseLeg = (current: ReturnType<typeof createGameController>) => {
      let next = current

      for (let visit = 0; visit < 3; visit += 1) {
        next = recordVisit(next, scoringVisit)
      }

      return next
    }
    let controller = createGameController({
      mode: GameModeId.X01,
      config: { startScore: 501, doubleIn: false, doubleOut: true },
      players: [human],
      matchFormat: {
        legsToWin: 4,
        startingPlayerIndex: 0,
        challenge,
      },
    })

    controller = loseLeg(controller)
    controller = recordVisit(controller, scoringVisit)

    expect(controller.session.matchProgress?.legLosses).toBe(1)
    expect(controller.session.matchProgress?.currentLeg).toBe(2)

    controller = controller.undoDart()

    expect(controller.session.matchProgress?.legLosses).toBe(1)
    expect(controller.session.matchProgress?.currentLeg).toBe(2)

    for (let leg = 0; leg < 3; leg += 1) {
      controller = loseLeg(controller)
    }

    expect(controller.isComplete).toBe(true)
    expect(controller.session.matchProgress?.legLosses).toBe(4)
    expect(controller.session.matchProgress?.currentLeg).toBe(4)
  })

  it('undoes an entire Bob 27 visit', () => {
    const human = createSoloHumanPlayer()
    let controller = createGameController({
      mode: GameModeId.Bob27,
      players: [human],
    })

    controller = controller.recordDarts([
      numberDart(1, DartMultiplier.Double),
      numberDart(1, DartMultiplier.Double),
      numberDart(20, DartMultiplier.Miss),
    ])

    expect(controller.session.visits).toHaveLength(1)
    expect(controller.scoreboard.players[0]?.primaryScore).toBe(31)

    const undone = controller.undoDart()

    expect(undone.session.visits).toHaveLength(0)
    expect(undone.pendingDarts).toHaveLength(0)
    expect(undone.scoreboard.players[0]?.primaryScore).toBe(27)
    expect(undone.scoreboard.players[0]?.secondaryLabel).toBe('Target D1')
  })

  it('marks hit-count modes as whole-visit undo', () => {
    expect(usesWholeVisitUndo(GameModeId.Bob27)).toBe(true)
    expect(usesWholeVisitUndo(GameModeId.ClaimTheBoard)).toBe(true)
    expect(usesWholeVisitUndo(GameModeId.BigNumbers)).toBe(true)
    expect(usesWholeVisitUndo(GameModeId.AroundTheClock)).toBe(false)
    expect(usesWholeVisitUndo(GameModeId.X01)).toBe(false)
  })

  it('undoes an entire Claim the Board visit', () => {
    const human = createSoloHumanPlayer()
    let controller = createGameController({
      mode: GameModeId.ClaimTheBoard,
      players: [human],
    })

    controller = controller.recordDarts([
      numberDart(1, DartMultiplier.Single),
      numberDart(1, DartMultiplier.Single),
      numberDart(20, DartMultiplier.Miss),
    ])

    expect(controller.session.visits).toHaveLength(1)
    expect(controller.scoreboard.players[0]?.secondaryLabel).toBe('Target 2')

    const undone = controller.undoDart()

    expect(undone.session.visits).toHaveLength(0)
    expect(undone.pendingDarts).toHaveLength(0)
    expect(undone.scoreboard.players[0]?.primaryScore).toBe(0)
    expect(undone.scoreboard.players[0]?.secondaryLabel).toBe('Target 1')
  })

  describe('Big Numbers whole-visit undo', () => {
    const advanceTo = (
      controller: ReturnType<typeof createGameController>,
      targetNumber: number,
    ) => {
      let next = controller

      for (let targetIndex = 0; targetIndex < targetNumber - 1; targetIndex += 1) {
        next = next.recordDarts(buildBigNumbersDartsForHitCount(1, targetIndex))
      }

      return next
    }

    it('restores the prior target after undoing an advance', () => {
      const human = createSoloHumanPlayer()
      let controller = createGameController({
        mode: GameModeId.BigNumbers,
        config: { requiredHits: BigNumbersRequiredHits.One },
        players: [human],
      })

      controller = advanceTo(controller, 18)
      expect(controller.scoreboard.players[0]?.primaryScore).toBe(18)

      controller = controller.recordDarts(buildBigNumbersDartsForHitCount(1, 17))
      expect(controller.scoreboard.players[0]?.primaryScore).toBe(19)
      expect(controller.session.visits.at(-1)?.metadata).toMatchObject({
        targetLabel: '18',
        advanced: true,
      })

      const undone = controller.undoDart()

      expect(undone.session.visits).toHaveLength(17)
      expect(undone.pendingDarts).toHaveLength(0)
      expect(undone.scoreboard.players[0]?.primaryScore).toBe(18)
      expect(undone.scoreboard.players[0]?.primaryDisplay).toBe('18/20')
    })

    it('restores the prior target after undoing a fallback visit', () => {
      const human = createSoloHumanPlayer()
      let controller = createGameController({
        mode: GameModeId.BigNumbers,
        config: { requiredHits: BigNumbersRequiredHits.One },
        players: [human],
      })

      controller = advanceTo(controller, 18)
      controller = controller.recordDarts(buildBigNumbersDartsForHitCount(0, 17))

      expect(controller.scoreboard.players[0]?.primaryScore).toBe(17)
      expect(controller.session.visits.at(-1)?.metadata).toMatchObject({
        targetLabel: '18',
        advanced: false,
        hitCount: 0,
      })

      const undone = controller.undoDart()

      expect(undone.pendingDarts).toHaveLength(0)
      expect(undone.scoreboard.players[0]?.primaryScore).toBe(18)
      expect(undone.session.visits.at(-1)?.metadata).toMatchObject({ targetLabel: '17' })
    })

    it('keeps target 1 after undoing a zero-hit visit that stayed on 1', () => {
      const human = createSoloHumanPlayer()
      let controller = createGameController({
        mode: GameModeId.BigNumbers,
        config: { requiredHits: BigNumbersRequiredHits.One },
        players: [human],
      })

      controller = controller.recordDarts(buildBigNumbersDartsForHitCount(0, 0))

      expect(controller.scoreboard.players[0]?.primaryScore).toBe(1)
      expect(controller.session.visits[0]?.metadata).toMatchObject({
        targetLabel: '1',
        advanced: false,
        hitCount: 0,
      })

      const undone = controller.undoDart()

      expect(undone.session.visits).toHaveLength(0)
      expect(undone.pendingDarts).toHaveLength(0)
      expect(undone.scoreboard.players[0]?.primaryScore).toBe(1)
    })

    it('applies the next visit from the restored target after undo', () => {
      const human = createSoloHumanPlayer()
      let controller = createGameController({
        mode: GameModeId.BigNumbers,
        config: { requiredHits: BigNumbersRequiredHits.One },
        players: [human],
      })

      controller = advanceTo(controller, 18)
      controller = controller.recordDarts(buildBigNumbersDartsForHitCount(1, 17))
      controller = controller.undoDart()

      expect(controller.scoreboard.players[0]?.primaryScore).toBe(18)
      expect(controller.pendingDarts).toHaveLength(0)

      const replaced = controller.recordDarts(buildBigNumbersDartsForHitCount(0, 17))

      expect(replaced.session.visits.at(-1)).toMatchObject({
        scoreBefore: 18,
        scoreAfter: 17,
        metadata: { targetLabel: '18', hitCount: 0, advanced: false },
      })
      expect(replaced.scoreboard.players[0]?.primaryScore).toBe(17)
      expect(replaced.pendingDarts).toHaveLength(0)
    })
  })
})
