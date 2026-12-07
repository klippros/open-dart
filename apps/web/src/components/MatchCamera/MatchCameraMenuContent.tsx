import { Box, Button, Link, Slider, Stack, Text } from '@chakra-ui/react'
import { useEffect } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { CAMERA_MENU_EXTERNAL_VALUE } from '../../lib/camera/cameraMenuSelection'
import { CAMERA_PRIVACY_NOTICE } from '../../lib/camera/cameraPrivacyNotice'
import { CAMERA_ZOOM_MAX, CAMERA_ZOOM_MIN } from '../../lib/camera/cropSquare'
import { CameraDeviceStatus } from '../../lib/camera/selectExactDevice'
import { MatchCameraSourceKind, useMatchCamera } from '../../hooks/matchCameraContext'
import { MatchCameraPreview } from './MatchCameraPreview'
import { MatchCameraQrPreview } from './MatchCameraQrPreview'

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

export const MatchCameraMenuContent = () => {
  const {
    localDevices,
    linkedCameras,
    pendingDeviceId,
    setPendingDeviceId,
    confirmedSource,
    confirmPendingLocal,
    applyCameraDraft,
    clearConfirmed,
    draftDirty,
    zoom,
    setZoom,
    canvasRef,
    previewStream,
    linkedPreviewStream,
    previewError,
    setPrivacyNoticeAccepted,
    refreshDevices,
    startLinkedCameraPairing,
    pairingUrl,
  } = useMatchCamera()

  const selectingExternal = pendingDeviceId === CAMERA_MENU_EXTERNAL_VALUE
  const selectingLinked =
    pendingDeviceId !== null && linkedCameras.some((camera) => camera.id === pendingDeviceId)
  const selectingLocal = pendingDeviceId !== null && !selectingExternal && !selectingLinked

  const showZoom =
    selectingLocal &&
    (previewStream !== null ||
      (confirmedSource?.kind === MatchCameraSourceKind.Local &&
        confirmedSource.id === pendingDeviceId))

  const showQr = selectingExternal && !(confirmedSource?.kind === MatchCameraSourceKind.Linked)

  const pendingIsConfirmed =
    confirmedSource !== null &&
    ((confirmedSource.kind === MatchCameraSourceKind.Local &&
      confirmedSource.id === pendingDeviceId) ||
      (confirmedSource.kind === MatchCameraSourceKind.Linked &&
        (selectingExternal || confirmedSource.id === pendingDeviceId)))

  const pendingLocalAvailable = localDevices.some(
    (device) =>
      device.deviceId === pendingDeviceId && device.status === CameraDeviceStatus.Available,
  )

  const canStartLocal = selectingLocal && !pendingIsConfirmed && pendingLocalAvailable

  const canApplyDraft =
    draftDirty &&
    (pendingIsConfirmed ||
      (selectingLocal && pendingLocalAvailable) ||
      selectingLinked ||
      (selectingExternal && confirmedSource?.kind === MatchCameraSourceKind.Linked))

  useEffect(() => {
    void refreshDevices({ requestPermission: true })
  }, [refreshDevices])

  useEffect(() => {
    if (!selectingExternal || pairingUrl !== null) {
      return
    }

    void startLinkedCameraPairing()
  }, [pairingUrl, selectingExternal, startLinkedCameraPairing])

  const onSelectionChange = (value: string) => {
    if (value === '') {
      setPendingDeviceId(null)
      return
    }
    setPendingDeviceId(value)
  }

  const onPrimaryAction = () => {
    if (draftDirty) {
      if (!canApplyDraft) {
        return
      }
      setPrivacyNoticeAccepted(true)
      void applyCameraDraft()
      return
    }

    if (confirmedSource !== null && pendingIsConfirmed) {
      clearConfirmed()
      return
    }

    if (!canStartLocal) {
      return
    }

    setPrivacyNoticeAccepted(true)
    void confirmPendingLocal()
  }

  const primaryDisabled = draftDirty ? !canApplyDraft : !pendingIsConfirmed && !canStartLocal

  const primaryLabel = draftDirty
    ? 'Apply changes'
    : pendingIsConfirmed
      ? 'Stop streaming'
      : 'Start streaming'

  const selectValue =
    pendingDeviceId ??
    (confirmedSource?.kind === MatchCameraSourceKind.Linked
      ? CAMERA_MENU_EXTERNAL_VALUE
      : (confirmedSource?.id ?? ''))

  return (
    <Stack gap={3}>
      <Box position="relative">
        {showQr ? (
          <MatchCameraQrPreview url={pairingUrl} />
        ) : (
          <MatchCameraPreview
            canvasRef={canvasRef}
            stream={previewStream}
            remoteStream={
              confirmedSource?.kind === MatchCameraSourceKind.Linked || selectingLinked
                ? linkedPreviewStream
                : null
            }
          />
        )}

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
        <option value="" style={{ color: '#111' }}>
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
        {linkedCameras.map((camera) => (
          <option key={camera.id} value={camera.id} style={{ color: '#111' }}>
            {camera.label}
          </option>
        ))}
        <option value={CAMERA_MENU_EXTERNAL_VALUE} style={{ color: '#111' }}>
          External camera
        </option>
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

      <Button colorPalette="blue" disabled={primaryDisabled} onClick={onPrimaryAction}>
        {primaryLabel}
      </Button>
    </Stack>
  )
}
