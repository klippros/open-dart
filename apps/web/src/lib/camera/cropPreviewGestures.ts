import { panCameraCrop, zoomCameraCropAtPreviewPoint } from './cropSquare'
import type { CameraCrop, CropSquareSource } from './cropSquare'

export interface PreviewPointer {
  x: number
  y: number
}

export const previewPointerDistance = (left: PreviewPointer, right: PreviewPointer): number =>
  Math.hypot(right.x - left.x, right.y - left.y)

export const previewPointerMidpoint = (
  left: PreviewPointer,
  right: PreviewPointer,
): PreviewPointer => ({
  x: (left.x + right.x) / 2,
  y: (left.y + right.y) / 2,
})

export const previewPointFromClient = (
  clientX: number,
  clientY: number,
  bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): PreviewPointer => {
  if (bounds.width <= 0 || bounds.height <= 0) {
    return { x: 0.5, y: 0.5 }
  }

  return {
    x: (clientX - bounds.left) / bounds.width,
    y: (clientY - bounds.top) / bounds.height,
  }
}

export const panCropFromPreviewDrag = (
  crop: CameraCrop,
  source: CropSquareSource,
  deltaX: number,
  deltaY: number,
  previewSize: number,
): CameraCrop => panCameraCrop(crop, source, deltaX, deltaY, previewSize)

export const zoomCropFromPreviewPinch = (
  crop: CameraCrop,
  source: CropSquareSource,
  startDistance: number,
  nextDistance: number,
  startZoom: number,
  previewPoint: PreviewPointer,
): CameraCrop => {
  if (startDistance <= 0 || nextDistance <= 0) {
    return crop
  }

  return zoomCameraCropAtPreviewPoint(
    crop,
    source,
    startZoom * (nextDistance / startDistance),
    previewPoint.x,
    previewPoint.y,
  )
}

export const zoomCropFromPreviewWheel = (
  crop: CameraCrop,
  source: CropSquareSource,
  deltaY: number,
  previewPoint: PreviewPointer,
): CameraCrop => {
  const nextZoom = crop.zoom * Math.exp(-deltaY * 0.002)
  return zoomCameraCropAtPreviewPoint(crop, source, nextZoom, previewPoint.x, previewPoint.y)
}
