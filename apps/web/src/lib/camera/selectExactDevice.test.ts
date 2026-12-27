import { describe, expect, it, vi } from 'vitest'
import {
  CameraDeviceStatus,
  buildExactVideoConstraints,
  findConfirmedDevice,
  firstAvailableCameraDeviceId,
  resolvePreferredCameraDeviceId,
  isExactDeviceFailure,
  listVideoInputDevices,
  mapVideoInputsToOptions,
} from './selectExactDevice'

describe('buildExactVideoConstraints', () => {
  it('requests video with an exact deviceId, ideal size/fps, and no audio', () => {
    expect(buildExactVideoConstraints('cam-1')).toEqual({
      audio: false,
      video: {
        deviceId: { exact: 'cam-1' },
        width: { ideal: 720 },
        height: { ideal: 720 },
        frameRate: { ideal: 5 },
      },
    })
  })
})

describe('isExactDeviceFailure', () => {
  it('treats overconstrained and not-readable as hard failures', () => {
    expect(isExactDeviceFailure(new DOMException('fail', 'OverconstrainedError'))).toBe(true)
    expect(isExactDeviceFailure(new DOMException('fail', 'NotReadableError'))).toBe(true)
    expect(isExactDeviceFailure(new DOMException('fail', 'NotFoundError'))).toBe(true)
    expect(isExactDeviceFailure(new DOMException('fail', 'NotAllowedError'))).toBe(false)
    expect(isExactDeviceFailure(new Error('other'))).toBe(false)
  })
})

describe('mapVideoInputsToOptions', () => {
  it('keeps only video inputs and labels unlabeled devices', () => {
    const devices = [
      { kind: 'audioinput', deviceId: 'mic', label: 'Mic' },
      { kind: 'videoinput', deviceId: 'cam-a', label: 'FaceTime HD' },
      { kind: 'videoinput', deviceId: '', label: '' },
    ] as MediaDeviceInfo[]

    expect(mapVideoInputsToOptions(devices)).toEqual([
      {
        deviceId: 'cam-a',
        label: 'FaceTime HD',
        status: CameraDeviceStatus.Available,
      },
      {
        deviceId: '',
        label: 'Camera 2',
        status: CameraDeviceStatus.PermissionNeeded,
      },
    ])
  })
})

describe('firstAvailableCameraDeviceId', () => {
  it('returns the first available camera with a real device id', () => {
    expect(
      firstAvailableCameraDeviceId([
        {
          deviceId: '',
          label: 'Hidden',
          status: CameraDeviceStatus.PermissionNeeded,
        },
        {
          deviceId: 'cam-a',
          label: 'A',
          status: CameraDeviceStatus.Available,
        },
        {
          deviceId: 'cam-b',
          label: 'B',
          status: CameraDeviceStatus.Available,
        },
      ]),
    ).toBe('cam-a')
  })

  it('returns null when nothing is selectable', () => {
    expect(
      firstAvailableCameraDeviceId([
        {
          deviceId: 'cam-x',
          label: 'X',
          status: CameraDeviceStatus.Unavailable,
        },
      ]),
    ).toBeNull()
  })
})

describe('resolvePreferredCameraDeviceId', () => {
  const devices = [
    {
      deviceId: 'cam-a',
      label: 'A',
      status: CameraDeviceStatus.Available,
    },
    {
      deviceId: 'cam-b',
      label: 'B',
      status: CameraDeviceStatus.Available,
    },
  ]

  it('returns the preferred camera when it is still available', () => {
    expect(resolvePreferredCameraDeviceId(devices, 'cam-b')).toBe('cam-b')
  })

  it('falls back to the first available camera without inventing a device', () => {
    expect(resolvePreferredCameraDeviceId(devices, 'cam-missing')).toBe('cam-a')
  })
})

describe('listVideoInputDevices', () => {
  it('probes getUserMedia when device ids are empty, then re-enumerates', async () => {
    const stop = vi.fn()
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop }],
    })
    const mediaDevices = {
      enumerateDevices: vi
        .fn()
        .mockResolvedValueOnce([
          { kind: 'videoinput', deviceId: '', label: '' },
        ] as MediaDeviceInfo[])
        .mockResolvedValueOnce([
          { kind: 'videoinput', deviceId: 'cam-a', label: 'FaceTime HD' },
        ] as MediaDeviceInfo[]),
      getUserMedia,
    } as unknown as MediaDevices

    await expect(listVideoInputDevices(mediaDevices)).resolves.toEqual([
      {
        deviceId: 'cam-a',
        label: 'FaceTime HD',
        status: CameraDeviceStatus.Available,
      },
    ])
    expect(getUserMedia).toHaveBeenCalledWith({
      video: true,
      audio: false,
    })
    expect(stop).toHaveBeenCalledOnce()
  })

  it('skips the probe when devices already have ids', async () => {
    const getUserMedia = vi.fn()
    const mediaDevices = {
      enumerateDevices: vi
        .fn()
        .mockResolvedValue([
          { kind: 'videoinput', deviceId: 'cam-a', label: 'FaceTime HD' },
        ] as MediaDeviceInfo[]),
      getUserMedia,
    } as unknown as MediaDevices

    await expect(listVideoInputDevices(mediaDevices)).resolves.toEqual([
      {
        deviceId: 'cam-a',
        label: 'FaceTime HD',
        status: CameraDeviceStatus.Available,
      },
    ])
    expect(getUserMedia).not.toHaveBeenCalled()
  })
})

describe('findConfirmedDevice', () => {
  const options = [
    {
      deviceId: 'cam-a',
      label: 'A',
      status: CameraDeviceStatus.Available,
    },
  ]

  it('returns null when nothing is confirmed', () => {
    expect(findConfirmedDevice(options, null)).toBeNull()
  })

  it('returns null when the confirmed id is gone instead of another camera', () => {
    expect(findConfirmedDevice(options, 'cam-missing')).toBeNull()
  })

  it('returns the matching confirmed device', () => {
    expect(findConfirmedDevice(options, 'cam-a')).toEqual(options[0])
  })
})
