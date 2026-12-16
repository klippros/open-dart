type DocumentWithWebkitFullscreen = Document & {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

type ElementWithWebkitFullscreen = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}

export const getFullscreenElement = (): Element | null => {
  const doc = document as DocumentWithWebkitFullscreen
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

export const isFullscreenSupported = (): boolean => {
  const doc = document as DocumentWithWebkitFullscreen
  return Boolean(document.fullscreenEnabled || doc.webkitFullscreenEnabled)
}

export const requestDocumentFullscreen = async (element: HTMLElement): Promise<void> => {
  const el = element as ElementWithWebkitFullscreen
  if (typeof element.requestFullscreen === 'function') {
    await element.requestFullscreen()
    return
  }
  if (typeof el.webkitRequestFullscreen === 'function') {
    await el.webkitRequestFullscreen()
  }
}

export const exitDocumentFullscreen = async (): Promise<void> => {
  const doc = document as DocumentWithWebkitFullscreen
  if (typeof document.exitFullscreen === 'function') {
    await document.exitFullscreen()
    return
  }
  if (typeof doc.webkitExitFullscreen === 'function') {
    await doc.webkitExitFullscreen()
  }
}

export const enterDocumentFullscreen = async (): Promise<boolean> => {
  if (!isFullscreenSupported() || getFullscreenElement() !== null) {
    return false
  }

  try {
    await requestDocumentFullscreen(document.documentElement)
    return getFullscreenElement() !== null
  } catch {
    return false
  }
}
