/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isMobileGameViewport } from './isMobileGameViewport'

const mockMatchMedia = (matches: boolean) => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      }) as unknown as MediaQueryList,
  )
}

describe('isMobileGameViewport', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns false when the viewport is wider than md', () => {
    mockMatchMedia(false)
    expect(isMobileGameViewport()).toBe(false)
  })

  it('returns true when the viewport matches the mobile media query', () => {
    mockMatchMedia(true)
    expect(isMobileGameViewport()).toBe(true)
  })
})
