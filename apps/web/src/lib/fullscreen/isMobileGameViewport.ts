/** Aligns with Chakra `md` — same breakpoint as compact match chrome in the header. */
const MOBILE_GAME_MEDIA = '(max-width: 48em)'

export const isMobileGameViewport = (): boolean => {
  if (typeof window === 'undefined') {
    return false
  }

  return window.matchMedia(MOBILE_GAME_MEDIA).matches
}
