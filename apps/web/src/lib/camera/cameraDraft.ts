import { CAMERA_MENU_EXTERNAL_VALUE } from './cameraMenuSelection'

export interface CameraDraftConfirmedSource {
  kind: 'local' | 'linked'
  id: string
}

export interface CameraDraftComparison {
  pendingDeviceId: string | null
  draftZoom: number
  confirmedSource: CameraDraftConfirmedSource | null
  liveZoom: number
}

/** True when menu drafts differ from the live confirmed camera/zoom. */
export const isCameraDraftDirty = ({
  pendingDeviceId,
  draftZoom,
  confirmedSource,
  liveZoom,
}: CameraDraftComparison): boolean => {
  if (confirmedSource === null) {
    return false
  }

  if (Math.abs(draftZoom - liveZoom) > 0.001) {
    return true
  }

  if (confirmedSource.kind === 'local') {
    return pendingDeviceId !== confirmedSource.id
  }

  // Linked: External or the linked id both mean "keep linked camera".
  return pendingDeviceId !== confirmedSource.id && pendingDeviceId !== CAMERA_MENU_EXTERNAL_VALUE
}

/** Pending selection to restore when discarding an unapplied menu draft. */
export const resolvePendingDeviceForConfirmed = (
  confirmedSource: CameraDraftConfirmedSource | null,
): string | null => {
  if (confirmedSource === null) {
    return null
  }
  if (confirmedSource.kind === 'linked') {
    return CAMERA_MENU_EXTERNAL_VALUE
  }
  return confirmedSource.id
}
