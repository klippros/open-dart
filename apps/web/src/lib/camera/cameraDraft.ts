import { cameraCropsEqual } from './cropSquare'
import type { CameraCrop } from './cropSquare'

export interface CameraDraftConfirmedSource {
  kind: 'local'
  id: string
}

export interface CameraDraftComparison {
  pendingDeviceId: string | null
  draftCrop: CameraCrop
  confirmedSource: CameraDraftConfirmedSource | null
  liveCrop: CameraCrop
}

/** True when menu drafts differ from the live confirmed camera/crop. */
export const isCameraDraftDirty = ({
  pendingDeviceId,
  draftCrop,
  confirmedSource,
  liveCrop,
}: CameraDraftComparison): boolean => {
  if (confirmedSource === null) {
    return false
  }

  if (!cameraCropsEqual(draftCrop, liveCrop)) {
    return true
  }

  return pendingDeviceId !== confirmedSource.id
}

/** Pending selection to restore when discarding an unapplied menu draft. */
export const resolvePendingDeviceForConfirmed = (
  confirmedSource: CameraDraftConfirmedSource | null,
): string | null => {
  if (confirmedSource === null) {
    return null
  }
  return confirmedSource.id
}
