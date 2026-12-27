import { createBrowserRouter, Navigate } from 'react-router-dom'
import { App } from './App'
import { AppRouteErrorPage } from './routes/AppRouteErrorPage'
import { AuthCallbackPage } from './routes/AuthCallbackPage'
import { GamePage } from './routes/GamePage'
import { HomePage } from './routes/HomePage'
import { ImpressumPage } from './routes/ImpressumPage'
import { PrivacyPolicyPage } from './routes/PrivacyPolicyPage'
import { LegacySetupRedirect } from './routes/LegacySetupRedirect'
import { OnlineMatchCameraPage } from './routes/OnlineMatchCameraPage'
import { OnlineMatchJoinPage } from './routes/OnlineMatchJoinPage'
import { OnlineMatchNewPage } from './routes/OnlineMatchNewPage'
import { OnlineMatchPage } from './routes/OnlineMatchPage'
import { OwnProfileRoute } from './routes/OwnProfileRoute'
import { PlayPage } from './routes/PlayPage'
import { PlayerProfilePage } from './routes/PlayerProfilePage'
import { LEGACY_PROFILE_PATHS, OWN_PROFILE_PATH } from './lib/profile/profileRoutes'

export const router = createBrowserRouter(
  [
    {
      element: <App />,
      children: [
        {
          // Keep AppHeader/nav mounted; only the outlet shows the error UI.
          errorElement: <AppRouteErrorPage />,
          children: [
            { index: true, element: <HomePage /> },
            { path: 'play', element: <PlayPage /> },
            { path: 'game', element: <GamePage /> },
            { path: 'game/match-setup', element: <LegacySetupRedirect /> },
            { path: 'game/setup', element: <LegacySetupRedirect /> },
            { path: 'game/around-the-clock/setup', element: <LegacySetupRedirect /> },
            { path: 'game/claim-the-board/setup', element: <LegacySetupRedirect /> },
            { path: 'game/hunter/setup', element: <LegacySetupRedirect /> },
            { path: 'game/bull-run/setup', element: <LegacySetupRedirect /> },
            { path: 'game/99-darts/setup', element: <LegacySetupRedirect /> },
            { path: 'game/big-numbers/setup', element: <LegacySetupRedirect /> },
            { path: 'match/new', element: <OnlineMatchNewPage /> },
            { path: 'match/join/:token', element: <OnlineMatchJoinPage /> },
            { path: 'match/:id/camera', element: <OnlineMatchCameraPage /> },
            { path: 'match/:id', element: <OnlineMatchPage /> },
            { path: 'auth/callback', element: <AuthCallbackPage /> },
            { path: OWN_PROFILE_PATH, element: <OwnProfileRoute /> },
            ...LEGACY_PROFILE_PATHS.map((path) => ({
              path,
              element: <Navigate to={OWN_PROFILE_PATH} replace />,
            })),
            { path: 'players/:userId', element: <PlayerProfilePage /> },
            { path: 'about', element: <Navigate to="/" replace /> },
            { path: 'impressum', element: <ImpressumPage /> },
            { path: 'privacy-policy', element: <PrivacyPolicyPage /> },
          ],
        },
      ],
    },
  ],
  { basename: '/' },
)
