import type { User } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { buildAuthRedirectUrl, stashAuthReturnPath } from '../lib/auth/authRedirect'
import { isSignInEnabled } from '../lib/klipprosHost'
import { getMyRequireMutualFollowForInvites } from '../lib/profile/profileApi'
import { isSupabaseConfigured, supabaseClient } from '../lib/supabase/client'
import {
  clearSyncedLocalSessionData,
  flushPendingSessionSync,
  retrySessionSync,
  startSessionSync,
  stopSessionSync,
} from '../lib/sync/sessionSync'
import { AuthStatus, SyncStatus } from '../types/auth'
import type { UserProfile } from '../types/auth'
import { AuthContext } from './authContext'

const getFallbackDisplayName = (user: User): string => {
  const fullName: unknown = user.user_metadata.full_name
  const name: unknown = user.user_metadata.name
  const metadataName = fullName ?? name

  if (typeof metadataName === 'string' && metadataName.trim() !== '') {
    return metadataName.trim()
  }

  const emailName = user.email?.split('@')[0]
  return emailName !== undefined && emailName !== '' ? emailName : 'You'
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [authStatus, setAuthStatus] = useState<AuthStatus>(
    isSupabaseConfigured ? AuthStatus.Loading : AuthStatus.Anonymous,
  )
  const [syncStatus, setSyncStatus] = useState(SyncStatus.Idle)
  const currentUserId = useRef<string | null>(null)

  const applyUser = useCallback(async (nextUser: User | null) => {
    // Supabase re-emits SIGNED_IN when a tab regains focus even if the
    // session did not change. Skip re-fetching the profile and restarting
    // sync so profile pages do not hot-reload on refocus.
    if (nextUser !== null && currentUserId.current === nextUser.id) {
      return
    }

    currentUserId.current = nextUser?.id ?? null
    setUser(nextUser)

    if (nextUser === null || supabaseClient === null) {
      stopSessionSync()
      setProfile(null)
      setAuthStatus(AuthStatus.Anonymous)
      setSyncStatus(SyncStatus.Idle)
      return
    }

    setAuthStatus(AuthStatus.Authenticated)
    const userId = nextUser.id
    const [{ data }, requireMutualFollowForInvites] = await Promise.all([
      supabaseClient
        .from('profiles')
        .select('user_id, display_name')
        .eq('user_id', userId)
        .maybeSingle(),
      getMyRequireMutualFollowForInvites(),
    ])

    if (currentUserId.current !== userId) {
      return
    }

    setProfile({
      userId,
      displayName:
        typeof data?.display_name === 'string'
          ? data.display_name
          : getFallbackDisplayName(nextUser),
      requireMutualFollowForInvites,
    })
    await startSessionSync(supabaseClient, setSyncStatus)
  }, [])

  useEffect(() => {
    if (supabaseClient === null) {
      return undefined
    }

    const client = supabaseClient
    const initializeSession = async () => {
      const { data } = await client.auth.getSession()
      void applyUser(data.session?.user ?? null)
    }
    void initializeSession()

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      void applyUser(session?.user ?? null)
    })

    return () => {
      subscription.unsubscribe()
      stopSessionSync()
    }
  }, [applyUser])

  useEffect(() => {
    const retry = () => {
      void retrySessionSync()
    }
    const retryWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        retry()
      }
    }

    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retryWhenVisible)

    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retryWhenVisible)
    }
  }, [])

  const signInWithGoogle = useCallback(async (returnTo?: string): Promise<string | null> => {
    if (!isSignInEnabled) {
      return 'Sign-in has moved to opendart.app.'
    }

    if (supabaseClient === null) {
      return 'Sign-in is not configured.'
    }

    stashAuthReturnPath(returnTo)
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: buildAuthRedirectUrl() },
    })

    return error?.message ?? null
  }, [])

  const signInWithEmail = useCallback(
    async (email: string, returnTo?: string): Promise<string | null> => {
      if (!isSignInEnabled) {
        return 'Sign-in has moved to opendart.app.'
      }

      if (supabaseClient === null) {
        return 'Sign-in is not configured.'
      }

      const normalizedEmail = email.trim()

      if (normalizedEmail === '' || !normalizedEmail.includes('@')) {
        return 'Enter a valid email address.'
      }

      stashAuthReturnPath(returnTo)
      const { error } = await supabaseClient.auth.signInWithOtp({
        email: normalizedEmail,
        options: { emailRedirectTo: buildAuthRedirectUrl() },
      })

      return error?.message ?? null
    },
    [],
  )

  const signOut = useCallback(async (): Promise<string | null> => {
    if (supabaseClient === null) {
      return null
    }

    await flushPendingSessionSync()
    clearSyncedLocalSessionData()
    stopSessionSync()
    const { error } = await supabaseClient.auth.signOut()
    return error?.message ?? null
  }, [])

  const clearSyncedSessions = useCallback(async (): Promise<string | null> => {
    if (supabaseClient === null || user === null) {
      return null
    }

    await retrySessionSync()
    const { error } = await supabaseClient.from('game_sessions').delete().eq('user_id', user.id)

    return error?.message ?? null
  }, [user])

  const setDisplayName = useCallback((displayName: string) => {
    setProfile((current) => (current === null ? current : { ...current, displayName }))
  }, [])

  const setRequireMutualFollowForInvites = useCallback((requireMutualFollowForInvites: boolean) => {
    setProfile((current) =>
      current === null ? current : { ...current, requireMutualFollowForInvites },
    )
  }, [])

  const value = useMemo(
    () => ({
      user,
      profile,
      authStatus,
      syncStatus,
      isConfigured: isSupabaseConfigured,
      signInWithGoogle,
      signInWithEmail,
      signOut,
      clearSyncedSessions,
      setDisplayName,
      setRequireMutualFollowForInvites,
    }),
    [
      user,
      profile,
      authStatus,
      syncStatus,
      signInWithGoogle,
      signInWithEmail,
      signOut,
      clearSyncedSessions,
      setDisplayName,
      setRequireMutualFollowForInvites,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
