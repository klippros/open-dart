import { Stack } from '@chakra-ui/react'
import type { RefObject } from 'react'
import { ShareResultButton } from './ShareResultButton'

export interface ShareResultActionsProps {
  shareRootRef: RefObject<HTMLElement | null>
  fileName?: string
}

/** Share (OS sheet / clipboard) plus Save (download) for desktop share sheets without Save. */
export const ShareResultActions = ({ shareRootRef, fileName }: ShareResultActionsProps) => (
  <Stack direction={{ base: 'column', sm: 'row' }} gap={3} w="full">
    <ShareResultButton shareRootRef={shareRootRef} mode="share" fileName={fileName} flex="1" />
    <ShareResultButton shareRootRef={shareRootRef} mode="save" fileName={fileName} flex="1" />
  </Stack>
)
