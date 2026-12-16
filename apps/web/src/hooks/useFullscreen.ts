import { useCallback, useEffect, useState } from 'react'
import {
  enterDocumentFullscreen,
  exitDocumentFullscreen,
  getFullscreenElement,
  isFullscreenSupported,
} from '../lib/fullscreen/documentFullscreen'

export const useFullscreen = () => {
  const [isFullscreen, setIsFullscreen] = useState(() => getFullscreenElement() !== null)
  const isSupported = isFullscreenSupported()

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(getFullscreenElement() !== null)
    }

    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('webkitfullscreenchange', syncFullscreen)

    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('webkitfullscreenchange', syncFullscreen)
      if (getFullscreenElement() !== null) {
        void exitDocumentFullscreen()
      }
    }
  }, [])

  const enter = useCallback(async () => {
    await enterDocumentFullscreen()
    setIsFullscreen(getFullscreenElement() !== null)
  }, [])

  const exit = useCallback(async () => {
    if (getFullscreenElement() === null) {
      return
    }
    await exitDocumentFullscreen()
    setIsFullscreen(false)
  }, [])

  const toggle = useCallback(async () => {
    if (getFullscreenElement() !== null) {
      await exit()
      return
    }
    await enter()
  }, [enter, exit])

  return { isFullscreen, isSupported, enter, exit, toggle }
}
