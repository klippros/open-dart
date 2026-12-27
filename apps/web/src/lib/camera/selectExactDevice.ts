import { beginCaptureSession, endCaptureSession } from '../audio/playbackContext'
import { CAMERA_CAPTURE_HEIGHT, CAMERA_CAPTURE_WIDTH, CAMERA_OUTPUT_FPS } from './cropSquare'

export enum CameraDeviceStatus {
  Available = 'available',
  Unavailable = 'unavailable',
  PermissionNeeded = 'permission_needed',
}

export interface CameraDeviceOption {
  deviceId: string
  label: string
  status: CameraDeviceStatus
}

/**
 * Build a getUserMedia constraint that pins the exact device.
 * deviceId stays exact so a failed open must not fall back to another camera.
 * Size/fps are ideal so weaker devices can still open.
 */
export const buildExactVideoConstraints = (deviceId: string): MediaStreamConstraints => ({
  audio: false,
  video: {
    deviceId: { exact: deviceId },
    width: { ideal: CAMERA_CAPTURE_WIDTH },
    height: { ideal: CAMERA_CAPTURE_HEIGHT },
    frameRate: { ideal: CAMERA_OUTPUT_FPS },
  },
})

/** True when the error means this exact device cannot be opened. */
export const isExactDeviceFailure = (error: unknown): boolean => {
  if (!(error instanceof DOMException)) {
    return false
  }

  return (
    error.name === 'OverconstrainedError' ||
    error.name === 'NotFoundError' ||
    error.name === 'NotReadableError' ||
    error.name === 'AbortError'
  )
}

export const mapVideoInputsToOptions = (
  devices: readonly MediaDeviceInfo[],
): CameraDeviceOption[] =>
  devices
    .filter((device) => device.kind === 'videoinput')
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label.trim() === '' ? `Camera ${String(index + 1)}` : device.label,
      status:
        device.deviceId === '' ? CameraDeviceStatus.PermissionNeeded : CameraDeviceStatus.Available,
    }))

export const firstAvailableCameraDeviceId = (
  devices: readonly CameraDeviceOption[],
): string | null =>
  devices.find(
    (device) => device.status === CameraDeviceStatus.Available && device.deviceId.trim() !== '',
  )?.deviceId ?? null

/**
 * Enumerate cameras, probing getUserMedia once when labels/ids are hidden
 * until the user grants permission (browsers return empty deviceId before that).
 */
export const listVideoInputDevices = async (
  mediaDevices: MediaDevices = navigator.mediaDevices,
): Promise<CameraDeviceOption[]> => {
  const read = async (): Promise<CameraDeviceOption[]> =>
    mapVideoInputsToOptions(await mediaDevices.enumerateDevices())

  let devices = await read()
  const needsPermission = devices.some(
    (device) =>
      device.status === CameraDeviceStatus.PermissionNeeded || device.deviceId.trim() === '',
  )

  if (!needsPermission) {
    return devices
  }

  beginCaptureSession()

  try {
    const probe = await mediaDevices.getUserMedia({ video: true, audio: false })
    probe.getTracks().forEach((track) => {
      track.stop()
    })
  } finally {
    endCaptureSession()
  }

  devices = await read()
  return devices
}

/**
 * Look up the confirmed device among the current list.
 * Returns null when it is missing — callers must not pick another device.
 */
export const findConfirmedDevice = (
  devices: readonly CameraDeviceOption[],
  confirmedDeviceId: string | null,
): CameraDeviceOption | null => {
  if (confirmedDeviceId === null) {
    return null
  }

  return devices.find((device) => device.deviceId === confirmedDeviceId) ?? null
}
