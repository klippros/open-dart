import { describe, expect, it } from 'vitest'
import { DEFAULT_CAMERA_CROP } from './cropSquare'
import { isCameraDraftDirty, resolvePendingDeviceForConfirmed } from './cameraDraft'

const crop = (overrides: Partial<typeof DEFAULT_CAMERA_CROP> = {}) => ({
  ...DEFAULT_CAMERA_CROP,
  ...overrides,
})

describe('isCameraDraftDirty', () => {
  it('is clean with no confirmed camera', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftCrop: crop({ zoom: 2 }),
        confirmedSource: null,
        liveCrop: DEFAULT_CAMERA_CROP,
      }),
    ).toBe(false)
  })

  it('detects zoom-only drafts on a local camera', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftCrop: crop({ zoom: 2 }),
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveCrop: DEFAULT_CAMERA_CROP,
      }),
    ).toBe(true)
  })

  it('detects pan-only drafts on a local camera', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftCrop: crop({ centerX: 0.3 }),
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveCrop: DEFAULT_CAMERA_CROP,
      }),
    ).toBe(true)
  })

  it('detects a different local device draft', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-b',
        draftCrop: DEFAULT_CAMERA_CROP,
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveCrop: DEFAULT_CAMERA_CROP,
      }),
    ).toBe(true)
  })

  it('is clean when device and crop match', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: 'cam-a',
        draftCrop: DEFAULT_CAMERA_CROP,
        confirmedSource: { kind: 'local', id: 'cam-a' },
        liveCrop: DEFAULT_CAMERA_CROP,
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
