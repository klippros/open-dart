import { IconButton } from '@chakra-ui/react'
import { faDownload, faShareNodes } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState } from 'react'
import { toolbarControlSize } from '../../layout'
import { buildShareImageFileName } from './buildShareImageFileName'
import type { ShareImageMode } from './shareElementAsImage'
import { deliverCapturedImage } from './shareElementAsImage'

export interface ShareResultButtonProps {
  getImageBlob: () => Promise<Blob>
  mode?: ShareImageMode
  fileNameParts?: (string | null | undefined)[]
  /** Resolved at click so tab/scope labels stay current without a re-render. */
  getFileNameParts?: () => (string | null | undefined)[]
  fileName?: string
}

type ShareButtonStatus = 'idle' | 'loading' | 'copied' | 'saved' | 'ready' | 'error'

const labelForStatus = (mode: ShareImageMode, status: ShareButtonStatus): string => {
  if (status === 'loading') {
    return mode === 'save' ? 'Saving…' : 'Sharing…'
  }

  if (status === 'copied') {
    return 'Copied!'
  }

  if (status === 'saved') {
    return 'Saved!'
  }

  if (status === 'ready') {
    return 'Tap to share'
  }

  if (status === 'error') {
    return mode === 'save' ? "Couldn't save" : "Couldn't share"
  }

  return mode === 'save' ? 'Save Screenshot' : 'Share Screenshot'
}

const isNotAllowedError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'NotAllowedError'

export const ShareResultButton = ({
  getImageBlob,
  mode = 'share',
  fileNameParts,
  getFileNameParts,
  fileName,
}: ShareResultButtonProps) => {
  const [status, setStatus] = useState<ShareButtonStatus>('idle')
  const resetTimerRef = useRef<number | null>(null)
  const label = labelForStatus(mode, status)

  const resolveFileName = (): string =>
    fileName ?? buildShareImageFileName(getFileNameParts?.() ?? fileNameParts ?? ['result'])

  const clearResetTimer = () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }

  const scheduleIdle = (delayMs: number) => {
    clearResetTimer()
    resetTimerRef.current = window.setTimeout(() => {
      setStatus('idle')
      resetTimerRef.current = null
    }, delayMs)
  }

  const handleClick = async () => {
    clearResetTimer()
    setStatus('loading')

    try {
      const blob = await getImageBlob()
      const outcome = await deliverCapturedImage(blob, { mode, fileName: resolveFileName() })

      if (outcome === 'copied') {
        setStatus('copied')
        scheduleIdle(2000)
        return
      }

      if (outcome === 'downloaded') {
        setStatus('saved')
        scheduleIdle(2000)
        return
      }

      setStatus('idle')
    } catch (error) {
      if (mode === 'share' && isNotAllowedError(error)) {
        // Image is ready; next tap can open the share sheet immediately.
        setStatus('ready')
        return
      }

      setStatus('error')
      scheduleIdle(2000)
    }
  }

  return (
    <IconButton
      type="button"
      aria-label={label}
      title={label}
      variant="ghost"
      color="whiteAlpha.800"
      minW={toolbarControlSize}
      w={toolbarControlSize}
      h={toolbarControlSize}
      p={0}
      _hover={{ color: 'white', bg: 'transparent' }}
      _active={{ bg: 'transparent' }}
      disabled={status === 'loading'}
      onClick={() => {
        void handleClick()
      }}
    >
      <FontAwesomeIcon
        icon={mode === 'save' ? faDownload : faShareNodes}
        style={{ fontSize: '1.25rem' }}
      />
    </IconButton>
  )
}
