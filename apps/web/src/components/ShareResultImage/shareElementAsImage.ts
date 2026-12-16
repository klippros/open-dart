import { toPng as defaultToPng } from 'html-to-image'

export type ShareImageOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled'

export type ShareImageMode = 'share' | 'save'

export interface ShareElementAsImageOptions {
  mode?: ShareImageMode
  fileName?: string
  shareTitle?: string
  toPng?: typeof defaultToPng
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  writeClipboardImage?: (blob: Blob) => Promise<void>
  downloadBlob?: (blob: Blob, fileName: string) => void
}

export interface DeliverCapturedImageOptions {
  mode?: ShareImageMode
  fileName?: string
  shareTitle?: string
  canShare?: (data: ShareData) => boolean
  share?: (data: ShareData) => Promise<void>
  writeClipboardImage?: (blob: Blob) => Promise<void>
  downloadBlob?: (blob: Blob, fileName: string) => void
}

const DEFAULT_FILE_NAME = 'opendart-result.png'
const DEFAULT_SHARE_TITLE = 'Open Dart result'
const SHARE_CAPTURE_MIN_WIDTH_PX = 640
const PNG_MIME = 'image/png'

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
  const blob = await response.blob()

  if (blob.type === PNG_MIME) {
    return blob
  }

  // Android canShare is picky about MIME types on File payloads.
  return new Blob([blob], { type: PNG_MIME })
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

/** True when the OS share sheet can take an image file (Chrome/Safari; not Firefox). */
export const canShareImageFiles = (
  canShare: (data: ShareData) => boolean = defaultCanShare,
): boolean => {
  if (typeof File === 'undefined') {
    return false
  }

  const probe = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'probe.png', {
    type: PNG_MIME,
  })

  return canShare({ files: [probe] })
}

/** True when clipboard image write is a viable Share fallback (desktop). */
export const canWriteClipboardPng = (): boolean => {
  if (
    typeof navigator === 'undefined' ||
    navigator.clipboard === undefined ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false
  }

  if (typeof ClipboardItem.supports === 'function') {
    return ClipboardItem.supports(PNG_MIME)
  }

  // Engines without supports() (older Safari) can still write image/png.
  return true
}

/**
 * Phones/tablets expect an OS share sheet for images. Clipboard-only "Share"
 * is a desktop fallback (and on Firefox Android it often just downloads).
 */
export const isCoarsePointerShareSurface = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }

  return window.matchMedia('(pointer: coarse)').matches
}

/** Share is only useful when it can do something other than a plain download. */
export const supportsDistinctShareAction = (
  canShare: (data: ShareData) => boolean = defaultCanShare,
): boolean =>
  canShareImageFiles(canShare) || (!isCoarsePointerShareSurface() && canWriteClipboardPng())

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

  await navigator.clipboard.write([new ClipboardItem({ [blob.type || PNG_MIME]: blob })])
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

export const prepareCloneForCapture = (clone: HTMLElement): void => {
  const excludedNodes = Array.from(clone.querySelectorAll('[data-share-exclude]'))

  for (const excluded of excludedNodes) {
    const selection = excluded.getAttribute('data-share-selection')?.trim()

    if (selection !== undefined && selection !== '') {
      const label = document.createElement('div')
      label.textContent = selection
      label.style.cssText = [
        'font-size:14px',
        'line-height:1.4',
        'color:rgba(255, 255, 255, 0.7)',
        'text-transform:uppercase',
        'letter-spacing:0.08em',
        'margin-bottom:12px',
      ].join(';')
      excluded.replaceWith(label)
      continue
    }

    excluded.remove()
  }
}

const appendShareSiteFooter = (clone: HTMLElement): void => {
  const body =
    clone.querySelector<HTMLElement>('[data-part="body"]') ??
    (clone.lastElementChild instanceof HTMLElement ? clone.lastElementChild : clone)

  const footer = document.createElement('div')
  footer.textContent = 'opendart.app'
  footer.style.cssText = [
    'margin-top:14px',
    'font-size:14px',
    'line-height:1.4',
    'color:rgba(255, 255, 255, 0.85)',
    'text-decoration:underline',
    'text-align:right',
  ].join(';')
  body.appendChild(footer)
}

const mountCaptureClone = async (
  source: HTMLElement,
): Promise<{ frame: HTMLElement; cleanup: () => void }> => {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;pointer-events:none;opacity:0;z-index:-1;'
  document.body.appendChild(host)

  const cloneNode = source.cloneNode(true)
  const widthPx = Math.max(
    Math.ceil(source.getBoundingClientRect().width),
    SHARE_CAPTURE_MIN_WIDTH_PX,
  )

  if (!(cloneNode instanceof HTMLElement)) {
    host.remove()
    throw new Error('Share capture clone is not an element')
  }

  cloneNode.style.width = `${widthPx}px`
  cloneNode.style.maxWidth = 'none'
  cloneNode.style.boxSizing = 'border-box'
  cloneNode.style.background = '#12182a'
  prepareCloneForCapture(cloneNode)
  appendShareSiteFooter(cloneNode)
  host.appendChild(cloneNode)
  await waitForImages(host)

  return {
    frame: cloneNode,
    cleanup: () => {
      host.remove()
    },
  }
}

export const captureElementAsPngBlob = async (
  source: HTMLElement,
  options: Pick<ShareElementAsImageOptions, 'toPng'> = {},
): Promise<Blob> => {
  const toPng = options.toPng ?? defaultToPng
  const { frame, cleanup } = await mountCaptureClone(source)

  try {
    const dataUrl = await toPng(frame, {
      cacheBust: true,
      pixelRatio: 2,
      backgroundColor: '#12182a',
    })

    return await dataUrlToBlob(dataUrl)
  } finally {
    cleanup()
  }
}

export const deliverCapturedImage = async (
  blob: Blob,
  options: DeliverCapturedImageOptions = {},
): Promise<ShareImageOutcome> => {
  const mode = options.mode ?? 'share'
  const fileName = options.fileName ?? DEFAULT_FILE_NAME
  const shareTitle = options.shareTitle ?? DEFAULT_SHARE_TITLE
  const canShare = options.canShare ?? defaultCanShare
  const share = options.share ?? defaultShare
  const writeClipboardImage = options.writeClipboardImage ?? defaultWriteClipboardImage
  const downloadBlob = options.downloadBlob ?? defaultDownloadBlob

  if (mode === 'save') {
    downloadBlob(blob, fileName)
    return 'downloaded'
  }

  const file = new File([blob], fileName, { type: blob.type || PNG_MIME })
  const shareData: ShareData = { files: [file], title: shareTitle }
  const supportsFileShare = canShare(shareData)

  if (supportsFileShare) {
    try {
      await share(shareData)
      return 'shared'
    } catch (error) {
      if (isAbortError(error)) {
        return 'cancelled'
      }

      // Do not fall through to download — that makes Share identical to Save on
      // Android when capture burns the user-activation window.
      throw error
    }
  }

  // Do not fall through to download — that makes Share identical to Save.
  await writeClipboardImage(blob)
  return 'copied'
}

export const shareElementAsImage = async (
  source: HTMLElement,
  options: ShareElementAsImageOptions = {},
): Promise<ShareImageOutcome> => {
  const blob = await captureElementAsPngBlob(source, { toPng: options.toPng })

  return deliverCapturedImage(blob, options)
}
