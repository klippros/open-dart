import type { NavigateFunction, NavigateOptions } from 'react-router-dom'
import { requestMobileGameFullscreen } from '../fullscreen/requestMobileGameFullscreen'

export interface GameNavigationState {
  explicitLaunch?: boolean
}

export const explicitGameLaunchState = (): GameNavigationState => ({
  explicitLaunch: true,
})

export const isExplicitGameLaunch = (state: unknown): boolean =>
  typeof state === 'object' &&
  state !== null &&
  (state as GameNavigationState).explicitLaunch === true

export const navigateToGame = (
  navigate: NavigateFunction,
  to: string,
  options?: NavigateOptions,
): void => {
  requestMobileGameFullscreen()
  void navigate(to, options)
}
