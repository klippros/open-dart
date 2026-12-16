import { Navigate, useLocation } from 'react-router-dom'
import { legacySetupPathToPlaySetup } from '../lib/routing/playSetup'

/** Redirects bookmarked legacy setup page URLs to /play?setup=... */
export const LegacySetupRedirect = () => {
  const location = useLocation()
  const target = legacySetupPathToPlaySetup(location.pathname, location.search)

  return <Navigate to={target ?? '/play'} replace />
}
