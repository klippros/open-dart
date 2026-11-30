import { Stack } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { ShareResultButton } from './ShareResultButton'
import { captureElementAsPngBlob } from './shareElementAsImage'

export interface ShareResultActionsProps {
  shareRootRef: RefObject<HTMLElement | null>
  fileName?: string
}

const startCapture = (
  shareRootRef: RefObject<HTMLElement | null>,
  preparedRef: { current: Promise<Blob> | null },
): Promise<Blob> => {
  if (preparedRef.current !== null) {
    return preparedRef.current
  }

  const source = shareRootRef.current

  if (source === null) {
    return Promise.reject(new Error('Share root unavailable'))
  }

  const capturePromise = (async () => {
    try {
      return await captureElementAsPngBlob(source)
    } catch (error) {
      preparedRef.current = null
      throw error
    }
  })()

  preparedRef.current = capturePromise
  return capturePromise
}

/** Share (OS sheet / clipboard) plus Save (download) for desktop share sheets without Save. */
export const ShareResultActions = ({ shareRootRef, fileName }: ShareResultActionsProps) => {
  const preparedRef = useRef<Promise<Blob> | null>(null)

  const getImageBlob = (): Promise<Blob> => startCapture(shareRootRef, preparedRef)

  useEffect(() => {
    // Warm the PNG before tap so Android still has user activation for share().
    const frame = window.requestAnimationFrame(() => {
      void (async () => {
        try {
          await startCapture(shareRootRef, preparedRef)
        } catch {
          // Retried on button click.
        }
      })()
    })

    return () => {
      window.cancelAnimationFrame(frame)
      preparedRef.current = null
    }
  }, [shareRootRef])

  return (
    <Stack direction={{ base: 'column', sm: 'row' }} gap={3} w="full">
      <ShareResultButton getImageBlob={getImageBlob} mode="share" fileName={fileName} flex="1" />
      <ShareResultButton getImageBlob={getImageBlob} mode="save" fileName={fileName} flex="1" />
    </Stack>
  )
}
