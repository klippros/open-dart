import { describe, expect, it } from 'vitest'
import {
  CAMERA_OUTPUT_MIN_SIZE,
  CAMERA_OUTPUT_SIZE,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  resolveCenteredCropWindow,
  resolveCropOutputSize,
} from './cropSquare'

describe('resolveCenteredCropWindow', () => {
  it('uses the largest centered square at zoom 1 for landscape', () => {
    expect(resolveCenteredCropWindow({ width: 1280, height: 720 }, 1)).toEqual({
      sx: 280,
      sy: 0,
      sw: 720,
      sh: 720,
    })
  })

  it('uses the largest centered square at zoom 1 for portrait', () => {
    expect(resolveCenteredCropWindow({ width: 720, height: 1280 }, 1)).toEqual({
      sx: 0,
      sy: 280,
      sw: 720,
      sh: 720,
    })
  })

  it('shrinks the centered square when zooming in', () => {
    expect(resolveCenteredCropWindow({ width: 1000, height: 1000 }, 2)).toEqual({
      sx: 250,
      sy: 250,
      sw: 500,
      sh: 500,
    })
  })

  it('clamps zoom below the minimum', () => {
    expect(resolveCenteredCropWindow({ width: 800, height: 600 }, CAMERA_ZOOM_MIN - 1)).toEqual(
      resolveCenteredCropWindow({ width: 800, height: 600 }, CAMERA_ZOOM_MIN),
    )
  })

  it('clamps zoom above the maximum', () => {
    expect(resolveCenteredCropWindow({ width: 800, height: 600 }, CAMERA_ZOOM_MAX + 2)).toEqual(
      resolveCenteredCropWindow({ width: 800, height: 600 }, CAMERA_ZOOM_MAX),
    )
  })
})

describe('resolveCropOutputSize', () => {
  it('never upscales past the source crop side or the 720 ceiling', () => {
    const source = { width: 1280, height: 720 }
    const zoomed = resolveCenteredCropWindow(source, 2)
    expect(zoomed.sw).toBe(360)
    expect(resolveCropOutputSize(zoomed.sw)).toBe(360)
    expect(resolveCropOutputSize(zoomed.sw)).toBeLessThanOrEqual(CAMERA_OUTPUT_SIZE)
    expect(resolveCropOutputSize(zoomed.sw)).toBeLessThanOrEqual(zoomed.sw)
  })

  it('caps a large source square at 720', () => {
    expect(resolveCropOutputSize(1440)).toBe(CAMERA_OUTPUT_SIZE)
  })

  it('floors tiny crops at the minimum', () => {
    expect(resolveCropOutputSize(100)).toBe(CAMERA_OUTPUT_MIN_SIZE)
  })
})
