import { Box, Button, Link, Slider, Stack, Text } from '@chakra-ui/react'
import { useEffect } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { CAMERA_PRIVACY_NOTICE } from '../../lib/camera/cameraPrivacyNotice'
import { CAMERA_ZOOM_MAX, CAMERA_ZOOM_MIN } from '../../lib/camera/cropSquare'
import { CameraDeviceStatus } from '../../lib/camera/selectExactDevice'
import { MatchCameraSourceKind, useMatchCamera } from '../../hooks/matchCameraContext'
import { MatchCameraPreview, TransmitPausedOverlay } from './MatchCameraPreview'

const selectStyles = {
  width: '100%',
  appearance: 'none' as const,
  background: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  borderRadius: '0.5rem',
  color: 'rgba(255, 255, 255, 0.92)',
  fontSize: '0.875rem',
  padding: '0.55rem 0.75rem',
}

export interface MatchCameraMenuContentProps {
  /** When false, Start/Stop leave the settings panel open (dedicated camera page). */
  closeOnStreamChange?: boolean
}

export const MatchCameraMenuContent = ({
  closeOnStreamChange = true,
}: MatchCameraMenuContentProps) => {
  const {
    localDevices,
    pendingDeviceId,
    setPendingDeviceId,
    confirmedSource,
    confirmPendingLocal,
    applyCameraDraft,
    clearConfirmed,
    transmitPaused,
    awakenTransmit,
    draftDirty,
    zoom,
    setZoom,
    crop,
    setCrop,
    previewSourceSize,
    canvasRef,
    previewStream,
    previewError,
    setPrivacyNoticeAccepted,
    setMenuOpen,
    refreshDevices,
  } = useMatchCamera()

  const selectingLocal = pendingDeviceId !== null

  const showZoom =
    selectingLocal &&
    (previewStream !== null ||
      (confirmedSource?.kind === MatchCameraSourceKind.Local &&
        confirmedSource.id === pendingDeviceId))

  const pendingIsConfirmed =
    confirmedSource !== null &&
    confirmedSource.kind === MatchCameraSourceKind.Local &&
    confirmedSource.id === pendingDeviceId

  const pendingLocalAvailable = localDevices.some(
    (device) =>
      device.deviceId === pendingDeviceId && device.status === CameraDeviceStatus.Available,
  )

  const canStartLocal = selectingLocal && !pendingIsConfirmed && pendingLocalAvailable

  const canApplyDraft =
    draftDirty && (pendingIsConfirmed || (selectingLocal && pendingLocalAvailable))

  useEffect(() => {
    void refreshDevices({ requestPermission: true })
  }, [refreshDevices])

  const onSelectionChange = (value: string) => {
    if (value === '') {
      return
    }
    setPendingDeviceId(value)
  }

  const onApplyChanges = () => {
    if (!canApplyDraft) {
      return
    }
    setPrivacyNoticeAccepted(true)
    void applyCameraDraft()
  }

  const onStartStreaming = () => {
    if (!canStartLocal) {
      return
    }
    setPrivacyNoticeAccepted(true)
    void (async () => {
      const started = await confirmPendingLocal()
      if (started && closeOnStreamChange) {
        setMenuOpen(false)
      }
    })()
  }

  const onStopStreaming = () => {
    clearConfirmed()
    if (closeOnStreamChange) {
      setMenuOpen(false)
      return
    }
    void refreshDevices({ requestPermission: true })
  }

  const isStreaming = confirmedSource !== null
  const selectValue = pendingDeviceId ?? confirmedSource?.id ?? ''
  const pausedOverlay =
    transmitPaused && isStreaming ? <TransmitPausedOverlay onAwaken={awakenTransmit} /> : null

  return (
    <Stack gap={3}>
      <Box position="relative">
        <MatchCameraPreview
          canvasRef={canvasRef}
          stream={previewStream}
          overlay={pausedOverlay}
          crop={crop}
          sourceSize={previewSourceSize}
          onCropChange={setCrop}
        />

        {showZoom ? (
          <Box
            position="absolute"
            top={3}
            right={3}
            bottom={3}
            display="flex"
            alignItems="stretch"
            pointerEvents="auto"
          >
            <Slider.Root
              orientation="vertical"
              min={CAMERA_ZOOM_MIN}
              max={CAMERA_ZOOM_MAX}
              step={0.1}
              value={[zoom]}
              height="100%"
              onValueChange={(details) => {
                const next = details.value[0]
                if (typeof next === 'number') {
                  setZoom(next)
                }
              }}
            >
              <Slider.Control>
                <Slider.Track bg="blackAlpha.600" w="3px">
                  <Slider.Range bg="whiteAlpha.800" />
                </Slider.Track>
                <Slider.Thumbs boxSize={3} bg="white" borderWidth={0} />
              </Slider.Control>
            </Slider.Root>
          </Box>
        ) : null}
      </Box>

      <select
        aria-label="Camera"
        value={selectValue}
        style={selectStyles}
        onChange={(event) => {
          onSelectionChange(event.target.value)
        }}
      >
        <option value="" disabled hidden>
          Select a camera
        </option>
        {localDevices
          .filter((device) => device.deviceId.trim() !== '')
          .map((device) => (
            <option
              key={device.deviceId}
              value={device.deviceId}
              disabled={device.status === CameraDeviceStatus.Unavailable}
              style={{ color: '#111' }}
            >
              {device.label}
              {device.status === CameraDeviceStatus.Unavailable ? ' — unavailable' : ''}
            </option>
          ))}
      </select>

      <Text fontSize="xs" color="whiteAlpha.600" lineHeight="1.45">
        {CAMERA_PRIVACY_NOTICE}{' '}
        <Link
          asChild
          color="whiteAlpha.800"
          textDecoration="underline"
          textUnderlineOffset="2px"
          _hover={{ color: 'white' }}
        >
          <RouterLink to="/privacy-policy" target="_blank" rel="noreferrer">
            Privacy policy
          </RouterLink>
        </Link>
      </Text>

      {previewError !== null ? (
        <Text fontSize="sm" color="red.300">
          {previewError}
        </Text>
      ) : null}

      {draftDirty ? (
        <Button colorPalette="blue" disabled={!canApplyDraft} onClick={onApplyChanges}>
          Apply changes
        </Button>
      ) : null}

      {isStreaming ? (
        <Button variant="destructive" onClick={onStopStreaming}>
          Stop streaming
        </Button>
      ) : (
        <Button colorPalette="blue" disabled={!canStartLocal} onClick={onStartStreaming}>
          Start streaming
        </Button>
      )}
    </Stack>
  )
}
