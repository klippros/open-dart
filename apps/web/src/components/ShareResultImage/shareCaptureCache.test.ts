/** @vitest-environment happy-dom */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildShareImageFileName } from './buildShareImageFileName'
import {
  invalidateShareCapture,
  observeShareRootChanges,
  readShareSelectionLabel,
  shareImageFileNameParts,
  startShareCapture,
} from './shareCaptureCache'
import type { ShareCaptureCache } from './shareCaptureCache'

const captureFromText = async (source: HTMLElement): Promise<Blob> =>
  new Blob([source.textContent ?? ''], { type: 'image/png' })

const blobText = async (blob: Blob): Promise<string> => blob.text()

const createShareRoot = (selection: string, stats: string): HTMLElement => {
  const root = document.createElement('div')
  root.setAttribute('data-share-root', '')

  const selector = document.createElement('div')
  selector.setAttribute('data-share-exclude', 'true')
  selector.setAttribute('data-share-selection', selection)
  selector.textContent = 'Match Leg 1 Leg 2'

  const table = document.createElement('div')
  table.textContent = stats

  root.append(selector, table)
  document.body.appendChild(root)
  return root
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('startShareCapture', () => {
  it('reuses a prepared blob until the cache is invalidated', async () => {
    const root = createShareRoot('Match', 'match-stats')
    const cache: ShareCaptureCache = { current: null }
    const capture = vi.fn(captureFromText)

    const first = await startShareCapture(() => root, cache, capture)
    root.querySelector('[data-share-selection]')?.setAttribute('data-share-selection', 'Leg 2')
    root.lastElementChild!.textContent = 'leg-2-stats'

    const stale = await startShareCapture(() => root, cache, capture)

    expect(await blobText(first)).toBe('Match Leg 1 Leg 2match-stats')
    expect(await blobText(stale)).toBe('Match Leg 1 Leg 2match-stats')
    expect(capture).toHaveBeenCalledOnce()
  })

  it('captures the live share root after invalidation', async () => {
    const root = createShareRoot('Match', 'match-stats')
    const cache: ShareCaptureCache = { current: null }
    const capture = vi.fn(captureFromText)

    await startShareCapture(() => root, cache, capture)

    root.querySelector('[data-share-selection]')?.setAttribute('data-share-selection', 'Leg 2')
    root.lastElementChild!.textContent = 'leg-2-stats'
    invalidateShareCapture(cache)

    const next = await startShareCapture(() => root, cache, capture)

    expect(await blobText(next)).toBe('Match Leg 1 Leg 2leg-2-stats')
    expect(capture).toHaveBeenCalledTimes(2)
  })

  it('does not drop a newer capture when an earlier one fails', async () => {
    const root = createShareRoot('Match', 'match-stats')
    const cache: ShareCaptureCache = { current: null }
    let rejectFirst: ((error: Error) => void) | undefined

    const firstCapture = startShareCapture(
      () => root,
      cache,
      () =>
        new Promise<Blob>((_resolve, reject) => {
          rejectFirst = reject
        }),
    )

    invalidateShareCapture(cache)

    const second = await startShareCapture(() => root, cache, captureFromText)
    rejectFirst?.(new Error('stale capture failed'))

    await expect(firstCapture).rejects.toThrow('stale capture failed')
    expect(cache.current).not.toBeNull()
    expect(await blobText(second)).toBe('Match Leg 1 Leg 2match-stats')
  })
})

describe('observeShareRootChanges', () => {
  it('notifies when the selected tab label or stats text change', async () => {
    const root = createShareRoot('Match', 'match-stats')
    const onChange = vi.fn()
    const disconnect = observeShareRootChanges(root, onChange)

    root.querySelector('[data-share-selection]')?.setAttribute('data-share-selection', 'Leg 2')
    await Promise.resolve()

    expect(onChange).toHaveBeenCalled()

    onChange.mockClear()
    root.lastElementChild!.textContent = 'leg-2-stats'
    await Promise.resolve()

    expect(onChange).toHaveBeenCalled()
    disconnect()
  })
})

describe('shareImageFileNameParts', () => {
  const at = new Date(2026, 2, 16, 19, 25, 34)

  it('appends the live selection label from the share root', () => {
    const root = createShareRoot('Leg 2', 'leg-2-stats')

    expect(readShareSelectionLabel(root)).toBe('Leg 2')
    expect(shareImageFileNameParts(['501'], root)).toEqual(['501', 'Leg 2'])
    expect(buildShareImageFileName(shareImageFileNameParts(['501'], root), at)).toBe(
      'opendart-501-leg-2-20260316-192534.png',
    )
  })

  it('keeps base parts when the share root has no selection', () => {
    const root = document.createElement('div')
    root.textContent = 'timeline'

    expect(shareImageFileNameParts(['3-dart average', '501'], root)).toEqual([
      '3-dart average',
      '501',
    ])
    expect(shareImageFileNameParts(undefined, null)).toEqual(['result'])
  })
})
