import { Stack } from '@chakra-ui/react'
import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { ShareResultButton } from './ShareResultButton'
import { supportsDistinctShareAction } from './shareElementAsImage'
import {
  invalidateShareCapture,
  observeShareRootChanges,
  shareImageFileNameParts,
  startShareCapture,
} from './shareCaptureCache'

export interface ShareResultActionsProps {
  shareRootRef: RefObject<HTMLElement | null>
  /** Human labels for the download name (mode, metric, scope). Timestamped at click. */
  fileNameParts?: (string | null | undefined)[]
  /** Explicit filename override (tests). */
  fileName?: string
}

/** Share (OS sheet / clipboard) plus Save (download) for desktop share sheets without Save. */
export const ShareResultActions = ({
  shareRootRef,
  fileNameParts,
  fileName,
}: ShareResultActionsProps) => {
  const preparedRef = useRef<Promise<Blob> | null>(null)
  // Hide Share when it cannot open a file share sheet (or desktop clipboard copy).
  const showShare = supportsDistinctShareAction()

  const getImageBlob = (): Promise<Blob> =>
    startShareCapture(() => shareRootRef.current, preparedRef)

  const getFileNameParts = (): (string | null | undefined)[] =>
    shareImageFileNameParts(fileNameParts, shareRootRef.current)

  useEffect(() => {
    let cancelled = false
    let frame = 0
    let disconnectObserver: (() => void) | undefined

    const scheduleWarmCapture = () => {
      if (cancelled) {
        return
      }

      window.cancelAnimationFrame(frame)
      // Warm the PNG before tap so Android still has user activation for share().
      frame = window.requestAnimationFrame(() => {
        frame = 0
        void (async () => {
          try {
            await startShareCapture(() => shareRootRef.current, preparedRef)
          } catch {
            // Retried on button click.
          }
        })()
      })
    }

    const attachObserver = () => {
      disconnectObserver?.()
      disconnectObserver = undefined

      const root = shareRootRef.current

      if (root === null) {
        return
      }

      disconnectObserver = observeShareRootChanges(root, () => {
        invalidateShareCapture(preparedRef)
        scheduleWarmCapture()
      })
    }

    attachObserver()
    scheduleWarmCapture()

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      disconnectObserver?.()
      preparedRef.current = null
    }
  }, [shareRootRef])

  return (
    <Stack direction="row" justify="flex-end" gap={1} w="full" px={6} pt={1} pb={1}>
      {showShare && (
        <ShareResultButton
          getImageBlob={getImageBlob}
          mode="share"
          getFileNameParts={getFileNameParts}
          fileName={fileName}
        />
      )}
      <ShareResultButton
        getImageBlob={getImageBlob}
        mode="save"
        getFileNameParts={getFileNameParts}
        fileName={fileName}
      />
    </Stack>
  )
}
