import { describe, expect, it } from 'vitest'
import {
  CAMERA_OUTPUT_MIN_SIZE,
  CAMERA_OUTPUT_SIZE,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  DEFAULT_CAMERA_CROP,
  clampCameraCrop,
  panCameraCrop,
  resolveCenteredCropWindow,
  resolveCropOutputSize,
  resolveCropWindow,
  zoomCameraCropAtPreviewPoint,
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

describe('resolveCropWindow', () => {
  it('pans horizontally at zoom 1 on landscape', () => {
    expect(
      resolveCropWindow({ width: 1280, height: 720 }, { zoom: 1, centerX: 0, centerY: 0.5 }),
    ).toEqual({
      sx: 0,
      sy: 0,
      sw: 720,
      sh: 720,
    })
  })

  it('pans vertically at zoom 1 on portrait', () => {
    expect(
      resolveCropWindow({ width: 720, height: 1280 }, { zoom: 1, centerX: 0.5, centerY: 1 }),
    ).toEqual({
      sx: 0,
      sy: 560,
      sw: 720,
      sh: 720,
    })
  })

  it('clamps a pan that would leave the frame', () => {
    expect(
      resolveCropWindow({ width: 1000, height: 1000 }, { zoom: 2, centerX: 0, centerY: 1 }),
    ).toEqual({
      sx: 0,
      sy: 500,
      sw: 500,
      sh: 500,
    })
  })
})

describe('clampCameraCrop', () => {
  it('falls back to the default center when values are invalid', () => {
    expect(clampCameraCrop({ zoom: Number.NaN, centerX: Number.NaN, centerY: 2 })).toEqual({
      zoom: CAMERA_ZOOM_MIN,
      centerX: 0.5,
      centerY: 1,
    })
  })

  it('recenters a zoom-1 landscape crop vertically', () => {
    expect(
      clampCameraCrop({ zoom: 1, centerX: 0.1, centerY: 0.1 }, { width: 1280, height: 720 }),
    ).toEqual({
      zoom: 1,
      centerX: 720 / 2 / 1280,
      centerY: 0.5,
    })
  })
})

describe('panCameraCrop', () => {
  it('moves the crop opposite the drag so the image follows the pointer', () => {
    const source = { width: 1000, height: 1000 }
    const next = panCameraCrop({ zoom: 2, centerX: 0.5, centerY: 0.5 }, source, 100, 0, 500)
    expect(next.centerX).toBeCloseTo(0.4)
    expect(next.centerY).toBeCloseTo(0.5)
  })
})

describe('zoomCameraCropAtPreviewPoint', () => {
  it('keeps the source point under the preview center when zooming in', () => {
    const source = { width: 1000, height: 1000 }
    const next = zoomCameraCropAtPreviewPoint(DEFAULT_CAMERA_CROP, source, 2, 0.5, 0.5)
    expect(next).toEqual({ zoom: 2, centerX: 0.5, centerY: 0.5 })
  })

  it('zooms toward an off-center preview point', () => {
    const source = { width: 1000, height: 1000 }
    const next = zoomCameraCropAtPreviewPoint(DEFAULT_CAMERA_CROP, source, 2, 0.25, 0.5)
    expect(next.zoom).toBe(2)
    expect(next.centerX).toBeCloseTo(0.375)
    expect(next.centerY).toBeCloseTo(0.5)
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
