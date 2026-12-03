import { Box } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { gameMainMaxWidth } from '../layout'

export interface GameBoardLayoutProps {
  children: ReactNode
}

/** Centers the scoreboard + picker column. Visit history lives in the score cards. */
export const GameBoardLayout = ({ children }: GameBoardLayoutProps) => (
  <Box
    w="full"
    maxW={gameMainMaxWidth}
    mx="auto"
    minH={0}
    h="100%"
    display="flex"
    flexDirection="column"
    flex="1"
  >
    {children}
  </Box>
)
