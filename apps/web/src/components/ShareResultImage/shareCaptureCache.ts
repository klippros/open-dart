import { captureElementAsPngBlob } from './shareElementAsImage'

export interface ShareCaptureCache {
  current: Promise<Blob> | null
}

export type CaptureShareRoot = (source: HTMLElement) => Promise<Blob>

export const SHARE_ROOT_MUTATION_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  characterData: true,
}

export const readShareSelectionLabel = (root: ParentNode | null): string | null => {
  if (root === null) {
    return null
  }

  const selection = root
    .querySelector('[data-share-selection]')
    ?.getAttribute('data-share-selection')
    ?.trim()

  return selection !== undefined && selection !== '' ? selection : null
}

/** Append the live Match/Leg (or similar) selection so names stay current without a re-render. */
export const shareImageFileNameParts = (
  baseParts: (string | null | undefined)[] | undefined,
  root: ParentNode | null,
): (string | null | undefined)[] => {
  const parts = [...(baseParts ?? [])]
  const selection = readShareSelectionLabel(root)

  if (selection !== null) {
    parts.push(selection)
  }

  return parts.length > 0 ? parts : ['result']
}

export const invalidateShareCapture = (cache: ShareCaptureCache): void => {
  cache.current = null
}

export const startShareCapture = (
  getSource: () => HTMLElement | null,
  cache: ShareCaptureCache,
  capture: CaptureShareRoot = captureElementAsPngBlob,
): Promise<Blob> => {
  if (cache.current !== null) {
    return cache.current
  }

  const source = getSource()

  if (source === null) {
    return Promise.reject(new Error('Share root unavailable'))
  }

  let capturePromise: Promise<Blob> | null = null

  capturePromise = (async () => {
    try {
      return await capture(source)
    } catch (error) {
      if (cache.current === capturePromise) {
        cache.current = null
      }

      throw error
    }
  })()

  cache.current = capturePromise
  return capturePromise
}

export const observeShareRootChanges = (root: HTMLElement, onChange: () => void): (() => void) => {
  const observer = new MutationObserver(() => {
    onChange()
  })

  observer.observe(root, SHARE_ROOT_MUTATION_OPTIONS)

  return () => {
    observer.disconnect()
  }
}
