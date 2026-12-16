import { cloneElement, useEffect, useRef } from 'react'
import { Box } from '@chakra-ui/react'
import { faCompress, faExpand } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useGameChrome } from '../../hooks/gameChromeContext'
import { useFullscreen } from '../../hooks/useFullscreen'
import { getFullscreenElement } from '../../lib/fullscreen/documentFullscreen'
import { isMobileGameViewport } from '../../lib/fullscreen/isMobileGameViewport'
import { createToolbarIconButton } from '../AppHeader/toolbarButtons'

/** Fullscreen toggle available only while a match is active. */
export const GameFullscreenControl = () => {
  const gameChrome = useGameChrome()
  const { isFullscreen, isSupported, toggle, enter } = useFullscreen()
  const userExitedFullscreen = useRef(false)

  useEffect(() => {
    const syncOptOut = () => {
      if (getFullscreenElement() === null) {
        userExitedFullscreen.current = true
      }
    }

    document.addEventListener('fullscreenchange', syncOptOut)
    document.addEventListener('webkitfullscreenchange', syncOptOut)

    return () => {
      document.removeEventListener('fullscreenchange', syncOptOut)
      document.removeEventListener('webkitfullscreenchange', syncOptOut)
    }
  }, [])

  useEffect(() => {
    if (!isSupported || !isMobileGameViewport() || userExitedFullscreen.current) {
      return
    }

    void enter()
  }, [enter, isSupported])

  if (gameChrome?.active !== true || !isSupported) {
    return null
  }

  return (
    <Box>
      {cloneElement(
        createToolbarIconButton(
          isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen',
          <FontAwesomeIcon icon={isFullscreen ? faCompress : faExpand} />,
        ),
        { onClick: () => void toggle() },
      )}
    </Box>
  )
}
