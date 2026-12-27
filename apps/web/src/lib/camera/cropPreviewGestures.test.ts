import { describe, expect, it } from 'vitest'
import { DEFAULT_CAMERA_CROP } from './cropSquare'
import {
  panCropFromPreviewDrag,
  previewPointFromClient,
  previewPointerDistance,
  zoomCropFromPreviewPinch,
  zoomCropFromPreviewWheel,
} from './cropPreviewGestures'

const source = { width: 1000, height: 1000 }

describe('previewPointFromClient', () => {
  it('maps client coordinates into preview space', () => {
    expect(
      previewPointFromClient(150, 80, { left: 100, top: 40, width: 200, height: 200 }),
    ).toEqual({ x: 0.25, y: 0.2 })
  })
})

describe('panCropFromPreviewDrag', () => {
  it('pans opposite the drag on the cropped preview', () => {
    const next = panCropFromPreviewDrag({ zoom: 2, centerX: 0.5, centerY: 0.5 }, source, 50, 0, 500)
    expect(next.centerX).toBeCloseTo(0.45)
  })
})

describe('zoomCropFromPreviewPinch', () => {
  it('scales zoom with pinch distance', () => {
    const next = zoomCropFromPreviewPinch(DEFAULT_CAMERA_CROP, source, 100, 200, 1, {
      x: 0.5,
      y: 0.5,
    })
    expect(next.zoom).toBe(2)
  })
})

describe('zoomCropFromPreviewWheel', () => {
  it('zooms in when scrolling up', () => {
    const next = zoomCropFromPreviewWheel(DEFAULT_CAMERA_CROP, source, -100, { x: 0.5, y: 0.5 })
    expect(next.zoom).toBeGreaterThan(1)
  })
})

describe('previewPointerDistance', () => {
  it('measures pinch span', () => {
    expect(previewPointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
  })
})
