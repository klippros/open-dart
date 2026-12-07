export interface CameraDraftConfirmedSource {
  kind: 'local'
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
