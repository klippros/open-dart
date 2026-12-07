export const readEnvironmentVariable = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

/**
 * `same-origin` resolves to `window.location.origin` so LAN `pnpm dev:host`
 * can proxy backend APIs through Vite's single HTTPS certificate.
 */
export const resolveBrowserServiceUrl = (value: unknown): string | undefined => {
  const configured = readEnvironmentVariable(value)
  if (configured === 'same-origin') {
    return typeof window !== 'undefined' ? window.location.origin : undefined
  }
  return configured
}
