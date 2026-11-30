import { Button } from '@chakra-ui/react'
import { faShareNodes } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import { shareElementAsImage } from './shareElementAsImage'

export interface ShareResultButtonProps {
  shareRootRef: RefObject<HTMLElement | null>
  playerName?: string | null
  fileName?: string
  w?: string | number
  flex?: string | number
}

type ShareButtonStatus = 'idle' | 'loading' | 'copied' | 'error'

const labelForStatus = (status: ShareButtonStatus): string => {
  if (status === 'loading') {
    return 'Sharing…'
  }

  if (status === 'copied') {
    return 'Copied!'
  }

  if (status === 'error') {
    return "Couldn't share"
  }

  return 'Share'
}

export const ShareResultButton = ({
  shareRootRef,
  playerName = null,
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

  const handleShare = async () => {
    const source = shareRootRef.current

    if (source === null) {
      setStatus('error')
      scheduleIdle(2000)
      return
    }

    clearResetTimer()
    setStatus('loading')

    try {
      const outcome = await shareElementAsImage(source, { playerName, fileName })

      if (outcome === 'copied') {
        setStatus('copied')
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
        void handleShare()
      }}
    >
      <FontAwesomeIcon icon={faShareNodes} style={{ marginRight: 8 }} />
      {labelForStatus(status)}
    </Button>
  )
}
