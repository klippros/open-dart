import { Box } from '@chakra-ui/react'
import type { ReactNode } from 'react'

export interface SquareBoardFrameProps {
  children: ReactNode
}

/**
 * Largest square that fits the remaining flex area: never wider than 100%,
 * height driven by leftover screen space.
 */
export const SquareBoardFrame = ({ children }: SquareBoardFrameProps) => (
  <Box
    flex="1"
    minH={0}
    w="full"
    position="relative"
    // Size queries so the square can pick the limiting axis.
    containerType="size"
  >
    <Box
      position="absolute"
      top="50%"
      left="50%"
      transform="translate(-50%, -50%)"
      aspectRatio={1}
      maxW="100%"
      maxH="100%"
      style={{
        width: 'min(100cqw, 100cqh)',
        height: 'min(100cqw, 100cqh)',
      }}
    >
      {children}
    </Box>
  </Box>
)
