import { describe, expect, it } from 'vitest'
import { CAMERA_MENU_EXTERNAL_VALUE } from './cameraMenuSelection'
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

  it('treats external as still-linked for a linked confirmation', () => {
    expect(
      isCameraDraftDirty({
        pendingDeviceId: CAMERA_MENU_EXTERNAL_VALUE,
        draftZoom: 1,
        confirmedSource: { kind: 'linked', id: 'phone-1' },
        liveZoom: 1,
      }),
    ).toBe(false)
  })
})

describe('resolvePendingDeviceForConfirmed', () => {
  it('restores external for linked cameras', () => {
    expect(resolvePendingDeviceForConfirmed({ kind: 'linked', id: 'phone-1' })).toBe(
      CAMERA_MENU_EXTERNAL_VALUE,
    )
  })

  it('restores the local device id', () => {
    expect(resolvePendingDeviceForConfirmed({ kind: 'local', id: 'cam-a' })).toBe('cam-a')
  })
})
