import { useEffect, useRef } from 'react'
import { clearAnnouncedCallouts } from '../lib/scoreCaller/announceCallout'
import { observeOnlineCallerSnapshot } from '../lib/scoreCaller/observeOnlineCallerSnapshot'
import { cancelCallouts } from '../lib/scoreCaller/speakCallout'
import type { PublicMatchState } from '../lib/matchServer/types'
import { useVisitScoreCaller } from './useVisitScoreCaller'

export interface UseOnlineScoreCallerInput {
  state: PublicMatchState
  currentUserId: string
  viewerDisplayName?: string | null
  opponentDisplayName?: string | null
}

export const useOnlineScoreCaller = ({
  state,
  currentUserId,
  viewerDisplayName,
  opponentDisplayName,
}: UseOnlineScoreCallerInput): void => {
  const callbacks = useVisitScoreCaller(state.mode, { requireForPlayerId: currentUserId })
  const previousStateRef = useRef<PublicMatchState | null>(null)
  const callbacksRef = useRef(callbacks)
  const matchIdRef = useRef(state.matchId)
  callbacksRef.current = callbacks
  matchIdRef.current = state.matchId

  useEffect(() => {
    observeOnlineCallerSnapshot({
      previous: previousStateRef.current,
      next: state,
      currentUserId,
      viewerDisplayName,
      opponentDisplayName,
      callbacks: callbacksRef.current,
    })
    previousStateRef.current = state
  }, [currentUserId, opponentDisplayName, state, viewerDisplayName])

  useEffect(
    () => () => {
      cancelCallouts()
      clearAnnouncedCallouts(matchIdRef.current)
    },
    [],
  )
}
