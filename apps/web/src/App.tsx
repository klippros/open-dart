import { Box, Flex } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AppErrorBoundary } from './components/AppErrorBoundary/AppErrorBoundary'
import { AppHeader } from './components/AppHeader/AppHeader'
import { Footer } from './components/Footer'
import { KlipprosSignedInRedirect } from './components/KlipprosSignedInRedirect/KlipprosSignedInRedirect'
import { MoveToOpenDartBanner } from './components/MoveToOpenDartBanner/MoveToOpenDartBanner'
import { PendingOnlineMatchInvitesBanner } from './components/PendingOnlineMatchInvitesBanner/PendingOnlineMatchInvitesBanner'
import { unlockPlaybackContext } from './lib/audio/playbackContext'
import { isLegacyPlayRoute } from './lib/klipprosHost'
import { preloadUiSounds } from './lib/uiSounds/playUiSounds'
import { AuthProvider } from './hooks/AuthProvider'
import { GameChromeProvider } from './hooks/GameChromeProvider'
import { MatchCameraProvider } from './hooks/MatchCameraProvider'
import { SettingsProvider } from './hooks/SettingsProvider'
import { VoiceControlProvider } from './hooks/VoiceControlProvider'

export const App = () => {
  const { pathname, search, hash } = useLocation()
  const [errorBoundaryNonce, setErrorBoundaryNonce] = useState(0)
  const isGameRoute = isLegacyPlayRoute(pathname)
  const errorBoundaryKey = `${pathname}${search}${hash}:${String(errorBoundaryNonce)}`

  useEffect(() => {
    const unlock = (): void => {
      void (async () => {
        await unlockPlaybackContext()
        preloadUiSounds()
      })()
    }

    window.addEventListener('pointerdown', unlock, { once: true, capture: true })
    window.addEventListener('keydown', unlock, { once: true, capture: true })

    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }, [])

  return (
    <AuthProvider>
      <SettingsProvider>
        <VoiceControlProvider>
          <MatchCameraProvider>
            <GameChromeProvider>
              <KlipprosSignedInRedirect />
              <Box
                h="100dvh"
                overflow="hidden"
                display="flex"
                flexDirection="column"
                position="relative"
              >
                <AppHeader />

                <Flex
                  as="main"
                  flex="1"
                  minH={0}
                  position="relative"
                  zIndex={1}
                  overflowX="clip"
                  overflowY={isGameRoute ? 'hidden' : 'auto'}
                  className="hide-scrollbar"
                >
                  <Flex
                    direction="column"
                    w="full"
                    minH="100%"
                    h={isGameRoute ? '100%' : undefined}
                  >
                    {!isGameRoute ? <MoveToOpenDartBanner /> : null}
                    {!isGameRoute ? <PendingOnlineMatchInvitesBanner /> : null}
                    <Box
                      flex="1"
                      minH={isGameRoute ? 0 : undefined}
                      h={isGameRoute ? '100%' : undefined}
                      display={isGameRoute ? 'flex' : undefined}
                      flexDirection={isGameRoute ? 'column' : undefined}
                    >
                      <AppErrorBoundary
                        key={errorBoundaryKey}
                        onReset={() => {
                          setErrorBoundaryNonce((current) => current + 1)
                        }}
                      >
                        <Outlet />
                      </AppErrorBoundary>
                    </Box>
                    {!isGameRoute && <Footer />}
                  </Flex>
                </Flex>
              </Box>
            </GameChromeProvider>
          </MatchCameraProvider>
        </VoiceControlProvider>
      </SettingsProvider>
    </AuthProvider>
  )
}
