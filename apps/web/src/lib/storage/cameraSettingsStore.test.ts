import { describe, expect, it } from 'vitest'
import { DEFAULT_CAMERA_CROP } from '../camera/cropSquare'
import type { StorageAdapter } from './localStorageAdapter'
import { StorageKey } from './storageKeys'
import {
  cropForDevice,
  loadCameraSettings,
  persistCameraCrop,
  rememberCameraCrop,
  saveCameraSettings,
} from './cameraSettingsStore'

const createMemoryStorage = (): StorageAdapter & { data: Map<string, string> } => {
  const data = new Map<string, string>()

  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

describe('cameraSettingsStore', () => {
  it('defaults to no preferred camera and no saved crops', () => {
    const storage = createMemoryStorage()
    expect(loadCameraSettings(storage)).toEqual({
      preferredDeviceId: null,
      cropsByDeviceId: {},
    })
  })

  it('saves and loads a preferred camera with its crop', () => {
    const storage = createMemoryStorage()
    persistCameraCrop('cam-a', { zoom: 2.5, centerX: 0.3, centerY: 0.6 }, storage)

    expect(loadCameraSettings(storage)).toEqual({
      preferredDeviceId: 'cam-a',
      cropsByDeviceId: {
        'cam-a': { zoom: 2.5, centerX: 0.3, centerY: 0.6 },
      },
    })
  })

  it('keeps each camera crop independent', () => {
    const storage = createMemoryStorage()
    persistCameraCrop('cam-a', { zoom: 3, centerX: 0.2, centerY: 0.4 }, storage)
    persistCameraCrop('cam-b', { zoom: 1.4, centerX: 0.7, centerY: 0.5 }, storage)

    const settings = loadCameraSettings(storage)
    expect(settings.preferredDeviceId).toBe('cam-b')
    expect(cropForDevice(settings, 'cam-a')).toEqual({ zoom: 3, centerX: 0.2, centerY: 0.4 })
    expect(cropForDevice(settings, 'cam-b')).toEqual({ zoom: 1.4, centerX: 0.7, centerY: 0.5 })
  })

  it('does not transfer a missing camera crop onto another camera', () => {
    const storage = createMemoryStorage()
    saveCameraSettings(
      {
        preferredDeviceId: 'cam-a',
        cropsByDeviceId: {
          'cam-a': { zoom: 3.2, centerX: 0.2, centerY: 0.8 },
        },
      },
      storage,
    )

    const settings = loadCameraSettings(storage)
    expect(cropForDevice(settings, 'cam-b')).toEqual(DEFAULT_CAMERA_CROP)
  })

  it('falls back to defaults for invalid stored JSON', () => {
    const storage = createMemoryStorage()
    storage.setItem(StorageKey.CameraSettings, '{"preferredDeviceId":12,"cropsByDeviceId":[]}')

    expect(loadCameraSettings(storage)).toEqual({
      preferredDeviceId: null,
      cropsByDeviceId: {},
    })
  })

  it('clamps stored crop values and ignores incomplete entries', () => {
    const storage = createMemoryStorage()
    storage.setItem(
      StorageKey.CameraSettings,
      JSON.stringify({
        preferredDeviceId: 'cam-a',
        cropsByDeviceId: {
          'cam-a': { zoom: 99, centerX: -1, centerY: 0.25 },
          'cam-b': { zoom: 2 },
        },
      }),
    )

    expect(loadCameraSettings(storage)).toEqual({
      preferredDeviceId: 'cam-a',
      cropsByDeviceId: {
        'cam-a': { zoom: 4, centerX: 0, centerY: 0.25 },
      },
    })
  })

  it('updates only the confirmed camera when remembering a crop', () => {
    const next = rememberCameraCrop(
      {
        preferredDeviceId: 'cam-a',
        cropsByDeviceId: {
          'cam-a': { zoom: 2, centerX: 0.4, centerY: 0.4 },
        },
      },
      'cam-b',
      { zoom: 1.5, centerX: 0.6, centerY: 0.55 },
    )

    expect(next).toEqual({
      preferredDeviceId: 'cam-b',
      cropsByDeviceId: {
        'cam-a': { zoom: 2, centerX: 0.4, centerY: 0.4 },
        'cam-b': { zoom: 1.5, centerX: 0.6, centerY: 0.55 },
      },
    })
  })
})
