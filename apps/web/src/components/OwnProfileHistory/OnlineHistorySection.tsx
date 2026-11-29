import { Heading, Stack, Text } from '@chakra-ui/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { resolveHumanPlayerName } from '@open-dart/game/game/playerFactory'
import { useUnexpectedError } from '../../hooks/useUnexpectedError'
import { getExpectedErrorMessage } from '../../lib/errors/expectedErrorMessage'
import { HISTORY_PAGE_SIZE } from '../../lib/history/historyPager'
import {
  getOnlineMatchCompletedAt,
  HistoryEntrySource,
} from '../../lib/history/onlineHistorySummary'
import { getMyOnlineMatchDetail, listMyOnlineMatchSummaries } from '../../lib/matchServer/api'
import { decorateOnlineSessionForViewer } from '../../lib/matchServer/onlinePlay'
import type { OnlineMatchHistoryRow, OnlineMatchSummary } from '../../lib/matchServer/types'
import { HistoryList } from '../HistoryList/HistoryList'
import type { HistoryListEntry } from '../HistoryList/HistoryList'

export interface OnlineHistorySectionProps {
  viewerUserId: string
  viewerDisplayName: string | undefined
  onOpenSession: (session: GameSession) => void
  onOpenMatch: (match: OnlineMatchHistoryRow) => void
}

export const OnlineHistorySection = ({
  viewerUserId,
  viewerDisplayName,
  onOpenSession,
  onOpenMatch,
}: OnlineHistorySectionProps) => {
  const { handleCaughtError } = useUnexpectedError()
  const [matches, setMatches] = useState<OnlineMatchSummary[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const firstPage = await listMyOnlineMatchSummaries(viewerUserId, {
          limit: HISTORY_PAGE_SIZE,
        })
        if (!cancelled) {
          setMatches(firstPage)
          setHasMore(firstPage.length === HISTORY_PAGE_SIZE)
          setError(null)
        }
      } catch (loadError) {
        if (cancelled) {
          return
        }
        if (!handleCaughtError(loadError)) {
          return
        }
        setMatches([])
        setHasMore(false)
        setError(getExpectedErrorMessage(loadError, 'Could not load online history.'))
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [handleCaughtError, viewerUserId])

  const handleLoadMore = useCallback(async () => {
    const last = matches.at(-1)
    if (loadingMore || !hasMore || last === undefined) {
      return
    }

    setLoadingMore(true)
    try {
      const more = await listMyOnlineMatchSummaries(viewerUserId, {
        beforeCompletedAt: getOnlineMatchCompletedAt(last),
        beforeId: last.id,
        limit: HISTORY_PAGE_SIZE,
      })
      setMatches((current) => {
        const known = new Set(current.map((match) => match.id))
        return [...current, ...more.filter((match) => !known.has(match.id))]
      })
      setHasMore(more.length === HISTORY_PAGE_SIZE)
    } catch (loadError) {
      if (!handleCaughtError(loadError)) {
        return
      }
      setHasMore(false)
      setError(getExpectedErrorMessage(loadError, 'Could not load online history.'))
    } finally {
      setLoadingMore(false)
    }
  }, [handleCaughtError, hasMore, loadingMore, matches, viewerUserId])

  const handleSelectMatch = useCallback(
    async (match: OnlineMatchSummary) => {
      try {
        const detail = await getMyOnlineMatchDetail(viewerUserId, match.id)
        if (detail?.session !== null && detail?.session !== undefined) {
          const opponentName = resolveHumanPlayerName(
            detail.opponentDisplayName ?? match.opponentDisplayName,
          )
          onOpenSession(
            decorateOnlineSessionForViewer(
              detail.session,
              viewerUserId,
              viewerDisplayName,
              opponentName,
            ),
          )
          return
        }

        onOpenMatch({
          ...(detail ?? { ...match, scorecardVersion: 1, session: null }),
          resultLabel: match.resultLabel,
        })
      } catch (detailError) {
        if (!handleCaughtError(detailError)) {
          return
        }
        onOpenMatch({ ...match, scorecardVersion: 1, session: null })
      }
    },
    [handleCaughtError, onOpenMatch, onOpenSession, viewerDisplayName, viewerUserId],
  )

  const entries = useMemo(
    (): HistoryListEntry[] =>
      matches.map((match) => ({
        source: HistoryEntrySource.Online as const,
        id: match.id,
        sortAt: getOnlineMatchCompletedAt(match),
        match,
        canOpenDetail: true,
      })),
    [matches],
  )

  return (
    <Stack as="section" aria-label="Online history" gap={4}>
      <Heading as="h2" size="xl" color="white" fontFamily="Archivo Black, sans-serif">
        Online history
      </Heading>
      {error !== null ? (
        <Text color="red.300" fontSize="sm">
          {error}
        </Text>
      ) : null}
      <HistoryList
        entries={entries}
        hasMore={hasMore}
        onLoadMore={() => {
          void handleLoadMore()
        }}
        onSelectSession={onOpenSession}
        onSelectOnlineMatch={(match) => {
          void handleSelectMatch(match)
        }}
        emptyMessage="No online matches yet."
      />
    </Stack>
  )
}
