import { resolveBrowserServiceUrl } from '../env'
import { isKlipprosHost, readBrowserHostname } from '../klipprosHost'
import { isSupabaseConfigured } from '../supabase/client'

/**
 * `same-origin` makes the browser talk to the Vite (or Pages) origin and rely on
 * a reverse proxy to the match Worker — used for LAN `pnpm dev:host` so devices
 * only trust one HTTPS certificate.
 */
export const matchServerUrl = resolveBrowserServiceUrl(import.meta.env.VITE_MATCH_SERVER_URL)

export const isMatchServerConfigured = matchServerUrl !== undefined

export const resolveOnlineMatchesEnabled = (
  supabaseConfigured: boolean,
  matchServerConfigured: boolean,
): boolean => supabaseConfigured && matchServerConfigured

export const isOnlineMatchesEnabled =
  !isKlipprosHost(readBrowserHostname()) &&
  resolveOnlineMatchesEnabled(isSupabaseConfigured, isMatchServerConfigured)
