import { toPng as defaultToPng } from 'html-to-image'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ShareResultFrame } from './ShareResultFrame'

export type ShareImageOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled'

export interface ShareElementAsImageOptions {
  playerName?: string | null
  fileName?: string
  shareTitle?: string
  toPng?: typeof defaultToPng
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  writeClipboardImage?: (blob: Blob) => Promise<void>
  downloadBlob?: (blob: Blob, fileName: string) => void
}

const DEFAULT_FILE_NAME = 'open-dart-result.png'
const DEFAULT_SHARE_TITLE = 'Open Dart result'

const waitForImages = async (root: ParentNode): Promise<void> => {
  const images = Array.from(root.querySelectorAll('img'))

  await Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete && image.naturalWidth > 0) {
            resolve()
            return
          }

          const done = () => {
            image.removeEventListener('load', done)
            image.removeEventListener('error', done)
            resolve()
          }

          image.addEventListener('load', done)
          image.addEventListener('error', done)
        }),
    ),
  )
}

const dataUrlToBlob = async (dataUrl: string): Promise<Blob> => {
  const response = await fetch(dataUrl)
  return response.blob()
}

const defaultCanShare = (data: ShareData): boolean => {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
    return false
  }

  try {
    return navigator.canShare(data)
  } catch {
    return false
  }
}

const defaultShare = async (data: ShareData): Promise<void> => {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    throw new Error('Web Share API unavailable')
  }

  await navigator.share(data)
}

const defaultWriteClipboardImage = async (blob: Blob): Promise<void> => {
  if (
    typeof navigator === 'undefined' ||
    navigator.clipboard === undefined ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('Clipboard image write unavailable')
  }

  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
}

const defaultDownloadBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError'

const mountBrandedCapture = async (
  source: HTMLElement,
  playerName: string | null,
): Promise<{ frame: HTMLElement; cleanup: () => void }> => {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;pointer-events:none;opacity:0;z-index:-1;'
  document.body.appendChild(host)

  const root = createRoot(host)
  const cloneNode = source.cloneNode(true)

  if (!(cloneNode instanceof HTMLElement)) {
    root.unmount()
    host.remove()
    throw new Error('Share capture clone is not an element')
  }

  flushSync(() => {
    root.render(
      <ShareResultFrame playerName={playerName}>
        <div data-share-slot="" />
      </ShareResultFrame>,
    )
  })

  const slot = host.querySelector('[data-share-slot]')

  if (slot === null) {
    root.unmount()
    host.remove()
    throw new Error('Share capture slot missing')
  }

  slot.appendChild(cloneNode)
  await waitForImages(host)

  const frame = host.firstElementChild

  if (!(frame instanceof HTMLElement)) {
    root.unmount()
    host.remove()
    throw new Error('Share capture frame missing')
  }

  return {
    frame,
    cleanup: () => {
      root.unmount()
      host.remove()
    },
  }
}

export const shareElementAsImage = async (
  source: HTMLElement,
  options: ShareElementAsImageOptions = {},
): Promise<ShareImageOutcome> => {
  const playerName = options.playerName ?? null
  const fileName = options.fileName ?? DEFAULT_FILE_NAME
  const shareTitle = options.shareTitle ?? DEFAULT_SHARE_TITLE
  const toPng = options.toPng ?? defaultToPng
  const canShare = options.canShare ?? defaultCanShare
  const share = options.share ?? defaultShare
  const writeClipboardImage = options.writeClipboardImage ?? defaultWriteClipboardImage
  const downloadBlob = options.downloadBlob ?? defaultDownloadBlob

  const { frame, cleanup } = await mountBrandedCapture(source, playerName)

  try {
    const dataUrl = await toPng(frame, {
      cacheBust: true,
      pixelRatio: 2,
      backgroundColor: '#12182a',
    })
    const blob = await dataUrlToBlob(dataUrl)
    const file = new File([blob], fileName, { type: blob.type || 'image/png' })
    const shareData: ShareData = { files: [file], title: shareTitle }

    if (canShare(shareData)) {
      try {
        await share(shareData)
        return 'shared'
      } catch (error) {
        if (isAbortError(error)) {
          return 'cancelled'
        }
      }
    }

    try {
      await writeClipboardImage(blob)
      return 'copied'
    } catch {
      downloadBlob(blob, fileName)
      return 'downloaded'
    }
  } finally {
    cleanup()
  }
}
