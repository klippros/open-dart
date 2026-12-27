import { DEFAULT_CAMERA_CROP, clampCameraCrop } from '../camera/cropSquare'
import type { CameraCrop } from '../camera/cropSquare'
import type { StorageAdapter } from './localStorageAdapter'
import { browserLocalStorage } from './localStorageAdapter'
import { StorageKey } from './storageKeys'

export interface CameraSettings {
  preferredDeviceId: string | null
  cropsByDeviceId: Record<string, CameraCrop>
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  preferredDeviceId: null,
  cropsByDeviceId: {},
}

const parseJson = (value: string | null): unknown => {
  if (value === null) {
    return null
  }

  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

const parseCameraCrop = (value: unknown): CameraCrop | null => {
  if (typeof value !== 'object' || value === null) {
    return null
  }

  const stored = value as Partial<CameraCrop>
  if (
    typeof stored.zoom !== 'number' ||
    typeof stored.centerX !== 'number' ||
    typeof stored.centerY !== 'number'
  ) {
    return null
  }

  return clampCameraCrop({
    zoom: stored.zoom,
    centerX: stored.centerX,
    centerY: stored.centerY,
  })
}

const parseCropsByDeviceId = (value: unknown): Record<string, CameraCrop> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }

  const crops: Record<string, CameraCrop> = {}
  for (const [deviceId, crop] of Object.entries(value)) {
    if (deviceId.trim() === '') {
      continue
    }
    const parsed = parseCameraCrop(crop)
    if (parsed !== null) {
      crops[deviceId] = parsed
    }
  }
  return crops
}

export const parseCameraSettings = (value: unknown): CameraSettings => {
  if (typeof value !== 'object' || value === null) {
    return DEFAULT_CAMERA_SETTINGS
  }

  const stored = value as Partial<CameraSettings>
  const preferredDeviceId =
    typeof stored.preferredDeviceId === 'string' && stored.preferredDeviceId.trim() !== ''
      ? stored.preferredDeviceId
      : null

  return {
    preferredDeviceId,
    cropsByDeviceId: parseCropsByDeviceId(stored.cropsByDeviceId),
  }
}

export const loadCameraSettings = (storage: StorageAdapter = browserLocalStorage): CameraSettings =>
  parseCameraSettings(parseJson(storage.getItem(StorageKey.CameraSettings)))

export const saveCameraSettings = (
  settings: CameraSettings,
  storage: StorageAdapter = browserLocalStorage,
): void => {
  storage.setItem(StorageKey.CameraSettings, JSON.stringify(settings))
}

export const cropForDevice = (settings: CameraSettings, deviceId: string): CameraCrop =>
  settings.cropsByDeviceId[deviceId] ?? DEFAULT_CAMERA_CROP

export const rememberCameraCrop = (
  settings: CameraSettings,
  deviceId: string,
  crop: CameraCrop,
): CameraSettings => ({
  preferredDeviceId: deviceId,
  cropsByDeviceId: {
    ...settings.cropsByDeviceId,
    [deviceId]: clampCameraCrop(crop),
  },
})

export const persistCameraCrop = (
  deviceId: string,
  crop: CameraCrop,
  storage: StorageAdapter = browserLocalStorage,
): CameraSettings => {
  const next = rememberCameraCrop(loadCameraSettings(storage), deviceId, crop)
  saveCameraSettings(next, storage)
  return next
}
