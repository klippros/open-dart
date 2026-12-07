/** Short consent line above Start streaming; details live on the privacy policy. */
export const CAMERA_PRIVACY_NOTICE = 'Show only your dartboard. No offensive content.'

export enum CameraStreamStatus {
  NotStreaming = 'not_streaming',
  ConnectedPaused = 'connected_paused',
  StreamingLive = 'streaming_live',
}

export const cameraStreamStatusLabel = (status: CameraStreamStatus): string => {
  if (status === CameraStreamStatus.StreamingLive) {
    return 'Streaming live'
  }

  if (status === CameraStreamStatus.ConnectedPaused) {
    return 'Connected (paused until your turn)'
  }

  return 'Not streaming'
}
