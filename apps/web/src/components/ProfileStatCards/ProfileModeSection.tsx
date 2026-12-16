import { Box, Flex, Heading, Stack } from '@chakra-ui/react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ProfileTrailingEdgeContext } from './profileTrailingEdge'
import type { ProfileTrailingEdge } from './profileTrailingEdge'

export interface ProfileModeSectionProps {
  /** Visible h2 title. Omit when `leading` supplies the header. */
  title?: string
  /** Replaces the title heading (e.g. variant filter as title). */
  leading?: ReactNode
  /** Section aria-label; defaults to `title` when set. */
  ariaLabel?: string
  trailing?: ReactNode
  children: ReactNode
}

// Use bottom vs top — offsetTop alone lies when align-items:center and heights differ.
const isTrailingWrapped = (primary: HTMLElement, trailingEl: HTMLElement): boolean =>
  trailingEl.offsetTop >= primary.offsetTop + primary.offsetHeight - 2

export const ProfileModeSection = ({
  title,
  leading,
  ariaLabel,
  trailing,
  children,
}: ProfileModeSectionProps) => {
  const headerRef = useRef<HTMLDivElement | null>(null)
  const primaryRef = useRef<HTMLDivElement | null>(null)
  const trailingRef = useRef<HTMLDivElement | null>(null)
  const [trailingEdge, setTrailingEdge] = useState<ProfileTrailingEdge>('end')
  const hasTrailing = trailing !== undefined && trailing !== null

  useLayoutEffect(() => {
    if (!hasTrailing) {
      return undefined
    }

    const updateEdge = () => {
      const primary = primaryRef.current
      const trailingEl = trailingRef.current
      if (primary === null || trailingEl === null) {
        return
      }
      setTrailingEdge(isTrailingWrapped(primary, trailingEl) ? 'start' : 'end')
    }

    updateEdge()
    const header = headerRef.current
    if (header === null || typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer = new ResizeObserver(updateEdge)
    observer.observe(header)
    return () => {
      observer.disconnect()
    }
  }, [hasTrailing, title, leading, trailing])

  return (
    <Stack as="section" gap={3} aria-label={ariaLabel ?? title}>
      <Flex ref={headerRef} w="full" minW={0} flexWrap="wrap" align="center" gap={3}>
        <Box ref={primaryRef} minW={0} w="fit-content" maxW="full">
          {title !== undefined && title !== '' ? (
            <Heading as="h2" size="lg" color="white" fontFamily="Archivo Black, sans-serif">
              {title}
            </Heading>
          ) : (
            leading
          )}
        </Box>
        {hasTrailing ? (
          <Box
            ref={trailingRef}
            flexShrink={0}
            // Same row: pin to the right. Wrapped: no auto margin → stays left under the filter.
            marginLeft={trailingEdge === 'end' ? 'auto' : '0'}
          >
            <ProfileTrailingEdgeContext.Provider value={trailingEdge}>
              {trailing}
            </ProfileTrailingEdgeContext.Provider>
          </Box>
        ) : null}
      </Flex>
      {children}
    </Stack>
  )
}
