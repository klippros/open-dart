import { enterDocumentFullscreen } from './documentFullscreen'
import { isMobileGameViewport } from './isMobileGameViewport'

/** Best-effort fullscreen from a user gesture (e.g. Start match). */
export const requestMobileGameFullscreen = (): void => {
  if (!isMobileGameViewport()) {
    return
  }

  void enterDocumentFullscreen()
}
