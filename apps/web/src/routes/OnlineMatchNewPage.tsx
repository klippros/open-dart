import { Navigate, useSearchParams } from 'react-router-dom'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { isOnlineMatchMode } from '@open-dart/game/game/onlineMatchSetup'
import { X01PresetId } from '@open-dart/game/x01/x01Presets'
import { isOnlineMatchesEnabled } from '../lib/matchServer/config'
import { buildOnlineSetupPath } from '../lib/matchServer/onlineSetup'
import { buildPlaySetupPath, buildX01PlaySetupPath, GameSetupId } from '../lib/routing/playSetup'

export const OnlineMatchNewPage = () => {
  const [searchParams] = useSearchParams()
  const rawMode = searchParams.get('mode')
  const matchMode = rawMode !== null && isOnlineMatchMode(rawMode) ? rawMode : null

  if (!isOnlineMatchesEnabled || matchMode === null) {
    return <Navigate to="/" replace />
  }

  if (matchMode === GameModeId.ClaimTheBoard) {
    return (
      <Navigate to={buildOnlineSetupPath(buildPlaySetupPath(GameSetupId.ClaimTheBoard))} replace />
    )
  }

  if (matchMode === GameModeId.Hunter) {
    return <Navigate to={buildOnlineSetupPath(buildPlaySetupPath(GameSetupId.Hunter))} replace />
  }

  if (matchMode === GameModeId.BullRun) {
    return <Navigate to={buildOnlineSetupPath(buildPlaySetupPath(GameSetupId.BullRun))} replace />
  }

  return (
    <Navigate
      to={buildOnlineSetupPath(buildX01PlaySetupPath({ preset: X01PresetId.FiveOhOne }))}
      replace
    />
  )
}
