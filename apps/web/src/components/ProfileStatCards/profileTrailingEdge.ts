import { createContext, useContext } from 'react'

/** Which screen edge the section trailing control sits on. */
export type ProfileTrailingEdge = 'start' | 'end'

export const ProfileTrailingEdgeContext = createContext<ProfileTrailingEdge>('end')

export const useProfileTrailingEdge = (): ProfileTrailingEdge =>
  useContext(ProfileTrailingEdgeContext)
