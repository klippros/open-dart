/**
 * Ideal getUserMedia size — 360p class. Capture stays cheap; zoom still crops
 * from whatever the device actually opens.
 */
export const CAMERA_CAPTURE_WIDTH = 640
export const CAMERA_CAPTURE_HEIGHT = 360

/** Max output size for the cropped dartboard square sent to peers (360p). */
export const CAMERA_OUTPUT_SIZE = 360

/** Never upscale below this floor — tiny crops stay readable and cheap. */
export const CAMERA_OUTPUT_MIN_SIZE = 180

/**
 * Frames per second for crop canvas capture and the outbound RTP encoding.
 * Board presence only — dart flight is not the goal.
 */
export const CAMERA_OUTPUT_FPS = 5

/** Encoder ceiling so a noisy scene cannot exceed the TURN budget. */
export const CAMERA_MAX_BITRATE_BPS = 150_000

/** Zoom 1 is the largest centered square; higher values shrink the source window. */
export const CAMERA_ZOOM_MIN = 1
export const CAMERA_ZOOM_MAX = 4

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

/**
 * Largest centered square in the camera frame, optionally zoomed in.
 * Zoom 1 uses the full inscribed square; zoom > 1 uses a smaller centered square.
 */
export const resolveCenteredCropWindow = (
  source: CropSquareSource,
  zoom: number,
): CropSquareWindow => {
  const safeZoom = Math.min(CAMERA_ZOOM_MAX, Math.max(CAMERA_ZOOM_MIN, zoom))
  const side = Math.min(source.width, source.height) / safeZoom
  return {
    sx: (source.width - side) / 2,
    sy: (source.height - side) / 2,
    sw: side,
    sh: side,
  }
}

/** Draw the centered crop into a square canvas. */
export const drawCenteredCrop = (
  ctx: CanvasRenderingContext2D,
  video: CanvasImageSource & {
    videoWidth?: number
    videoHeight?: number
    width?: number
    height?: number
  },
  zoom: number,
  outputSize: number = CAMERA_OUTPUT_SIZE,
): void => {
  const width =
    typeof video.videoWidth === 'number' && video.videoWidth > 0
      ? video.videoWidth
      : (video.width ?? 0)
  const height =
    typeof video.videoHeight === 'number' && video.videoHeight > 0
      ? video.videoHeight
      : (video.height ?? 0)

  if (width <= 0 || height <= 0) {
    return
  }

  const crop = resolveCenteredCropWindow({ width, height }, zoom)
  ctx.clearRect(0, 0, outputSize, outputSize)
  ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outputSize, outputSize)
}
