/** @vitest-environment happy-dom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepareCloneForCapture, shareElementAsImage } from './shareElementAsImage'

vi.mock('html-to-image', () => ({
  toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
}))

const pngBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })

afterEach(() => {
  vi.unstubAllGlobals()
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

describe('shareElementAsImage', () => {
  it('uses the Web Share API in share mode when files can be shared', async () => {
    const share = vi.fn(async () => undefined)
    const writeClipboardImage = vi.fn(async () => undefined)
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
      writeClipboardImage,
      downloadBlob,
      toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
    })

    expect(outcome).toBe('shared')
    expect(share).toHaveBeenCalledOnce()
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('copies to the clipboard when share-with-files is unavailable', async () => {
    const writeClipboardImage = vi.fn(async () => undefined)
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
      canShare: () => false,
      share: vi.fn(async () => undefined),
      writeClipboardImage,
      downloadBlob,
      toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
    })

    expect(outcome).toBe('copied')
    expect(writeClipboardImage).toHaveBeenCalledOnce()
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('downloads in save mode without opening the share sheet', async () => {
    const share = vi.fn(async () => undefined)
    const writeClipboardImage = vi.fn(async () => undefined)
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
      mode: 'save',
      canShare: () => true,
      share,
      writeClipboardImage,
      downloadBlob,
      toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
    })

    expect(outcome).toBe('downloaded')
    expect(share).not.toHaveBeenCalled()
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).toHaveBeenCalledOnce()
  })

  it('returns cancelled when the user aborts the share sheet', async () => {
    const writeClipboardImage = vi.fn(async () => undefined)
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
      share: vi.fn(async () => {
        throw new DOMException('Share canceled', 'AbortError')
      }),
      writeClipboardImage,
      downloadBlob,
      toPng: vi.fn(async () => 'data:image/png;base64,aaaa'),
    })

    expect(outcome).toBe('cancelled')
    expect(writeClipboardImage).not.toHaveBeenCalled()
    expect(downloadBlob).not.toHaveBeenCalled()
  })
})
