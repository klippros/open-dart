import type { AppGameController } from '@open-dart/game/game/createSession'
import { announceCalloutOnce, legRequireCalloutKey, legStartCalloutKey } from './announceCallout'
import { buildLegStartCallout } from './buildLegStartCallout'
import { buildVisitStartCallout } from './buildVisitStartCallout'

export const announceLegStartCallout = (
  controller: AppGameController,
  options: { includeRequire?: boolean } = {},
): void => {
  const sessionId = controller.session.id
  const leg = controller.session.matchProgress?.currentLeg ?? 1

  announceCalloutOnce(legStartCalloutKey(sessionId, leg), buildLegStartCallout(controller))

  if (options.includeRequire === false) {
    return
  }

  announceCalloutOnce(legRequireCalloutKey(sessionId, leg), buildVisitStartCallout(controller))
}
