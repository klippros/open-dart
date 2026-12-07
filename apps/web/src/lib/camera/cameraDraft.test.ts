import { describe, expect, it } from 'vitest'
import { isCameraDraftDirty, resolvePendingDeviceForConfirmed } from './cameraDraft'

describe('isCameraDraftDirty', () => {
  it('is clean with no confirmed camera', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftZoom: 2,
        confirmedSource: null,
        liveZoom: 1,
      }),
    ).toBe(false)
  })

  it('detects zoom-only drafts on a local camera', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftZoom: 2,
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveZoom: 1,
      }),
    ).toBe(true)
  })

  it('detects a different local device draft', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-b',
        draftZoom: 1,
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveZoom: 1,
      }),
    ).toBe(true)
  })

  it('is clean when device and zoom match', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftZoom: 1,
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveZoom: 1,
      }),
    ).toBe(false)
  })
})

describe('resolvePendingDeviceForConfirmed', () => {
  it('restores the local device id', () => {
    expect(resolvePendingDeviceForConfirmed({ kind: 'local', id: 'cam-a' })).toBe('cam-a')
  })

  it('returns null with no confirmation', () => {
    expect(resolvePendingDeviceForConfirmed(null)).toBeNull()
  })
})
