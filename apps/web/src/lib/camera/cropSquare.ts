/** Max side length of the cropped dartboard square sent to peers. */
export const CAMERA_OUTPUT_SIZE = 720

/** Never upscale below this floor — tiny crops stay readable and cheap. */
export const CAMERA_OUTPUT_MIN_SIZE = 360

/**
 * Frames per second for crop canvas capture and the outbound RTP encoding.
 * Board presence only — dart flight is not the goal.
 */
export const CAMERA_OUTPUT_FPS = 5

/** Encoder ceiling so a noisy scene cannot exceed the TURN budget. */
export const CAMERA_MAX_BITRATE_BPS = 150_000

/** Zoom 1 is the largest inscribed square; higher values shrink the source window. */
export const CAMERA_ZOOM_MIN = 1
export const CAMERA_ZOOM_MAX = 4

const CROP_VALUE_EPSILON = 0.001

/**
 * Canvas / encode size for a crop window: never larger than the source square
 * or CAMERA_OUTPUT_SIZE, and never smaller than CAMERA_OUTPUT_MIN_SIZE.
 */
export const resolveCropOutputSize = (sourceSide: number): number => {
  if (!Number.isFinite(sourceSide) || sourceSide <= 0) {
    return CAMERA_OUTPUT_MIN_SIZE
  }
  return Math.max(CAMERA_OUTPUT_MIN_SIZE, Math.min(CAMERA_OUTPUT_SIZE, Math.round(sourceSide)))
}

export interface CropSquareSource {
  width: number
  height: number
}

export interface CropSquareWindow {
  sx: number
  sy: number
  sw: number
  sh: number
}

export interface CameraCrop {
  zoom: number
  /** Normalized crop center in source space, 0–1. */
  centerX: number
  centerY: number
}

export const DEFAULT_CAMERA_CROP: CameraCrop = {
  zoom: CAMERA_ZOOM_MIN,
  centerX: 0.5,
  centerY: 0.5,
}

export const clampCameraZoom = (zoom: number): number => {
  if (!Number.isFinite(zoom)) {
    return CAMERA_ZOOM_MIN
  }
  return Math.min(CAMERA_ZOOM_MAX, Math.max(CAMERA_ZOOM_MIN, zoom))
}

const clampUnit = (value: number, fallback: number): number => {
  if (!Number.isFinite(value)) {
    return fallback
  }
  return Math.min(1, Math.max(0, value))
}

export const cameraCropsEqual = (left: CameraCrop, right: CameraCrop): boolean =>
  Math.abs(left.zoom - right.zoom) <= CROP_VALUE_EPSILON &&
  Math.abs(left.centerX - right.centerX) <= CROP_VALUE_EPSILON &&
  Math.abs(left.centerY - right.centerY) <= CROP_VALUE_EPSILON

/**
 * Square crop window from zoom plus a normalized center.
 * Zoom 1 uses the full inscribed square; the center is clamped so the square stays in frame.
 */
export const resolveCropWindow = (source: CropSquareSource, crop: CameraCrop): CropSquareWindow => {
  const safeZoom = clampCameraZoom(crop.zoom)
  const side = Math.min(source.width, source.height) / safeZoom
  const half = side / 2
  const centerX = clampUnit(crop.centerX, 0.5) * source.width
  const centerY = clampUnit(crop.centerY, 0.5) * source.height
  const cx = Math.min(source.width - half, Math.max(half, centerX))
  const cy = Math.min(source.height - half, Math.max(half, centerY))
  return {
    sx: cx - half,
    sy: cy - half,
    sw: side,
    sh: side,
  }
}

/** Clamp zoom and keep the crop center inside the frame when the source size is known. */
export const clampCameraCrop = (crop: CameraCrop, source?: CropSquareSource | null): CameraCrop => {
  const zoom = clampCameraZoom(crop.zoom)
  const centerX = clampUnit(crop.centerX, DEFAULT_CAMERA_CROP.centerX)
  const centerY = clampUnit(crop.centerY, DEFAULT_CAMERA_CROP.centerY)
  if (source === undefined || source === null || source.width <= 0 || source.height <= 0) {
    return { zoom, centerX, centerY }
  }

  const window = resolveCropWindow(source, { zoom, centerX, centerY })
  return {
    zoom,
    centerX: (window.sx + window.sw / 2) / source.width,
    centerY: (window.sy + window.sh / 2) / source.height,
  }
}

/**
 * Largest centered square in the camera frame, optionally zoomed in.
 * Zoom 1 uses the full inscribed square; zoom > 1 uses a smaller centered square.
 */
export const resolveCenteredCropWindow = (
  source: CropSquareSource,
  zoom: number,
): CropSquareWindow => resolveCropWindow(source, { zoom, centerX: 0.5, centerY: 0.5 })

/** Drag the cropped preview; the crop window moves opposite the pointer. */
export const panCameraCrop = (
  crop: CameraCrop,
  source: CropSquareSource,
  deltaX: number,
  deltaY: number,
  previewSize: number,
): CameraCrop => {
  if (previewSize <= 0 || source.width <= 0 || source.height <= 0) {
    return clampCameraCrop(crop, source)
  }

  const window = resolveCropWindow(source, crop)
  return clampCameraCrop(
    {
      zoom: crop.zoom,
      centerX: crop.centerX - (deltaX / previewSize) * (window.sw / source.width),
      centerY: crop.centerY - (deltaY / previewSize) * (window.sh / source.height),
    },
    source,
  )
}

/**
 * Zoom while keeping the source point under a preview point (0–1) as stable as the frame allows.
 */
export const zoomCameraCropAtPreviewPoint = (
  crop: CameraCrop,
  source: CropSquareSource,
  nextZoom: number,
  previewX: number,
  previewY: number,
): CameraCrop => {
  if (source.width <= 0 || source.height <= 0) {
    return clampCameraCrop({ ...crop, zoom: nextZoom }, source)
  }

  const current = resolveCropWindow(source, crop)
  const px = clampUnit(previewX, 0.5)
  const py = clampUnit(previewY, 0.5)
  const sourceX = current.sx + px * current.sw
  const sourceY = current.sy + py * current.sh
  const zoom = clampCameraZoom(nextZoom)
  const side = Math.min(source.width, source.height) / zoom
  return clampCameraCrop(
    {
      zoom,
      centerX: (sourceX - px * side + side / 2) / source.width,
      centerY: (sourceY - py * side + side / 2) / source.height,
    },
    source,
  )
}

type CropVideoSource = CanvasImageSource & {
  videoWidth?: number
  videoHeight?: number
  width?: number
  height?: number
}

const readVideoSize = (video: CropVideoSource): CropSquareSource | null => {
  const width =
    typeof video.videoWidth === 'number' && video.videoWidth > 0
      ? video.videoWidth
      : (video.width ?? 0)
  const height =
    typeof video.videoHeight === 'number' && video.videoHeight > 0
      ? video.videoHeight
      : (video.height ?? 0)

  if (width <= 0 || height <= 0) {
    return null
  }

  return { width, height }
}

/** Draw a zoomed and panned square crop into a square canvas. */
export const drawCrop = (
  ctx: CanvasRenderingContext2D,
  video: CropVideoSource,
  crop: CameraCrop,
  outputSize: number = CAMERA_OUTPUT_SIZE,
): void => {
  const size = readVideoSize(video)
  if (size === null) {
    return
  }

  const window = resolveCropWindow(size, crop)
  ctx.clearRect(0, 0, outputSize, outputSize)
  ctx.drawImage(video, window.sx, window.sy, window.sw, window.sh, 0, 0, outputSize, outputSize)
}
