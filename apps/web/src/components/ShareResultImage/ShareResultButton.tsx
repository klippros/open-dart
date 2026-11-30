import { Button } from '@chakra-ui/react'
import { faDownload, faShareNodes } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { ShareImageMode } from './shareElementAsImage'
import { shareElementAsImage } from './shareElementAsImage'

export interface ShareResultButtonProps {
  shareRootRef: RefObject<HTMLElement | null>
  mode?: ShareImageMode
  fileName?: string
  w?: string | number
  flex?: string | number
}

type ShareButtonStatus = 'idle' | 'loading' | 'copied' | 'saved' | 'error'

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

  if (status === 'error') {
    return mode === 'save' ? "Couldn't save" : "Couldn't share"
  }

  return mode === 'save' ? 'Save Screenshot' : 'Share Screenshot'
}

export const ShareResultButton = ({
  shareRootRef,
  mode = 'share',
  fileName,
  w,
  flex,
}: ShareResultButtonProps) => {
  const [status, setStatus] = useState<ShareButtonStatus>('idle')
  const resetTimerRef = useRef<number | null>(null)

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
    const source = shareRootRef.current

    if (source === null) {
      setStatus('error')
      scheduleIdle(2000)
      return
    }

    clearResetTimer()
    setStatus('loading')

    try {
      const outcome = await shareElementAsImage(source, { mode, fileName })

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
    } catch {
      setStatus('error')
      scheduleIdle(2000)
    }
  }

  return (
    <Button
      type="button"
      variant="cta"
      w={w}
      flex={flex}
      disabled={status === 'loading'}
      onClick={() => {
        void handleClick()
      }}
    >
      <FontAwesomeIcon
        icon={mode === 'save' ? faDownload : faShareNodes}
        style={{ marginRight: 8 }}
      />
      {labelForStatus(mode, status)}
    </Button>
  )
}
