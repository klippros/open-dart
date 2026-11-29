import { Button, HStack } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { useUnexpectedError } from '../../hooks/useUnexpectedError'
import { getMyFollowCounts } from '../../lib/social/followApi'
import type { MyFollowCounts } from '../../lib/social/followApi'
import { FollowListKind, formatFollowCountLabel } from '../../lib/social/followListKind'
import { ProfileFollowListDialog } from '../ProfileFollowListDialog/ProfileFollowListDialog'

const FOLLOW_LIST_KINDS = [FollowListKind.Followers, FollowListKind.Following] as const

export const ProfileFollowCounts = () => {
  const { handleCaughtError } = useUnexpectedError()
  const [counts, setCounts] = useState<MyFollowCounts | null>(null)
  const [openList, setOpenList] = useState<FollowListKind | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const next = await getMyFollowCounts()
        if (!cancelled) {
          setCounts(next)
        }
      } catch (loadError) {
        if (cancelled) {
          return
        }
        if (!handleCaughtError(loadError)) {
          return
        }
        setCounts(null)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [handleCaughtError])

  return (
    <>
      <HStack gap={1} flexShrink={0} flexWrap="nowrap">
        {FOLLOW_LIST_KINDS.map((kind) => {
          const count =
            kind === FollowListKind.Followers ? counts?.followerCount : counts?.followingCount

          return (
            <Button
              key={kind}
              variant="ghost"
              size="sm"
              color="whiteAlpha.800"
              fontWeight="normal"
              px={2}
              _hover={{ color: 'white', bg: 'whiteAlpha.100' }}
              onClick={() => {
                setOpenList(kind)
              }}
            >
              {formatFollowCountLabel(kind, count ?? 0)}
            </Button>
          )
        })}
      </HStack>
      <ProfileFollowListDialog
        kind={openList}
        onClose={() => {
          setOpenList(null)
        }}
        onUnfollowed={() => {
          setCounts((current) => {
            if (current === null) {
              return null
            }

            return {
              ...current,
              followingCount: Math.max(0, current.followingCount - 1),
            }
          })
        }}
      />
    </>
  )
}
