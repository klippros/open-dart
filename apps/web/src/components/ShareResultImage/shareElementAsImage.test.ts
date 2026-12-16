/** @vitest-environment happy-dom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  canShareImageFiles,
  canWriteClipboardPng,
  deliverCapturedImage,
  isCoarsePointerShareSurface,
  prepareCloneForCapture,
  shareElementAsImage,
  supportsDistinctShareAction,
} from './shareElementAsImage'

vi.mock('html-to-image', () => ({
  toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
}))

const pngBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })

const mockPointerCoarse = (matches: boolean) => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query === '(pointer: coarse)' ? matches : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      }) as unknown as MediaQueryList,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

describe('prepareCloneForCapture', () => {
  it('replaces excluded selectors with the selection label', () => {
    const root = document.createElement('div')
    const selector = document.createElement('div')
    selector.setAttribute('data-share-exclude', 'true')
    selector.setAttribute('data-share-selection', 'Leg 2')
    selector.textContent = 'Match Leg 1 Leg 2'
    root.appendChild(selector)

    prepareCloneForCapture(root)

    expect(root.querySelector('[data-share-exclude]')).toBeNull()
    expect(root.textContent).toBe('Leg 2')
  })
})

describe('share capability detection', () => {
  it('detects file share support from canShare', () => {
    expect(canShareImageFiles(() => true)).toBe(true)
    expect(canShareImageFiles(() => false)).toBe(false)
  })

  it('requires a distinct share path before showing Share', () => {
    mockPointerCoarse(false)
    expect(supportsDistinctShareAction(() => true)).toBe(true)
    expect(supportsDistinctShareAction(() => false)).toBe(canWriteClipboardPng())
  })

  it('ignores clipboard-only Share on coarse-pointer surfaces', () => {
    mockPointerCoarse(true)
    expect(isCoarsePointerShareSurface()).toBe(true)
    expect(supportsDistinctShareAction(() => false)).toBe(false)
    expect(supportsDistinctShareAction(() => true)).toBe(true)
  })

  it('allows clipboard Share on fine-pointer surfaces', () => {
    mockPointerCoarse(false)
    expect(isCoarsePointerShareSurface()).toBe(false)
    expect(supportsDistinctShareAction(() => false)).toBe(canWriteClipboardPng())
  })
})

describe('deliverCapturedImage', () => {
  it('uses the Web Share API in share mode when files can be shared', async () => {
    const share = vi.fn(async () => undefined)
    const writeClipboardImage = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()

    const outcome = await deliverCapturedImage(pngBlob, {
      mode: 'share',
      canShare: () => true,
      share,
      writeClipboardImage,
      downloadBlob,
    })

    expect(outcome).toBe('shared')
    expect(share).toHaveBeenCalledOnce()
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('copies to the clipboard when share-with-files is unavailable', async () => {
    const writeClipboardImage = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()

    const outcome = await deliverCapturedImage(pngBlob, {
      mode: 'share',
      canShare: () => false,
      share: vi.fn(async () => undefined),
      writeClipboardImage,
      downloadBlob,
    })

    expect(outcome).toBe('copied')
    expect(writeClipboardImage).toHaveBeenCalledOnce()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('downloads in save mode without opening the share sheet', async () => {
    const share = vi.fn(async () => undefined)
    const writeClipboardImage = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()

    const outcome = await deliverCapturedImage(pngBlob, {
      mode: 'save',
      canShare: () => true,
      share,
      writeClipboardImage,
      downloadBlob,
    })

    expect(outcome).toBe('downloaded')
    expect(share).not.toHaveBeenCalled()
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).toHaveBeenCalledOnce()
  })

  it('returns cancelled when the user aborts the share sheet', async () => {
    const writeClipboardImage = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()

    const outcome = await deliverCapturedImage(pngBlob, {
      mode: 'share',
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException('Share canceled', 'AbortError')
      }),
      writeClipboardImage,
      downloadBlob,
    })

    expect(outcome).toBe('cancelled')
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('does not download when file share fails after losing user activation', async () => {
    const writeClipboardImage = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()

    await expect(
      deliverCapturedImage(pngBlob, {
        mode: 'share',
        canShare: () => true,
        share: vi.fn(async () => {
          throw new DOMException('Share not allowed', 'NotAllowedError')
        }),
        writeClipboardImage,
        downloadBlob,
      }),
    ).rejects.toMatchObject({ name: 'NotAllowedError' })

    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('does not download when clipboard share fails', async () => {
    const downloadBlob = vi.fn()

    await expect(
      deliverCapturedImage(pngBlob, {
        mode: 'share',
        canShare: () => false,
        share: vi.fn(async () => undefined),
        writeClipboardImage: vi.fn(async () => {
          throw new Error('Clipboard write failed')
        }),
        downloadBlob,
      }),
    ).rejects.toThrow('Clipboard write failed')

    expect(downloadBlob).not.toHaveBeenCalled()
  })
})

describe('shareElementAsImage', () => {
  it('captures then delivers through the share path', async () => {
    const share = vi.fn(async () => undefined)
    const downloadBlob = vi.fn()
    const source = document.createElement('div')
    source.textContent = 'summary'
    document.body.appendChild(source)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        blob: async () => pngBlob,
      })),
    )

    const outcome = await shareElementAsImage(source, {
      mode: 'share',
      canShare: () => true,
      share,
      downloadBlob,
      toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
    })

    expect(outcome).toBe('shared')
    expect(share).toHaveBeenCalledOnce()
    expect(downloadBlob).not.toHaveBeenCalled()
  })
})
