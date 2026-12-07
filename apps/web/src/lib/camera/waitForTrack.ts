/** Poll until `getTrack` returns a track or `timeoutMs` elapses. */
export const waitForTrack = async (
  getTrack: () => MediaStreamTrack | null,
  timeoutMs: number,
): Promise<MediaStreamTrack | null> => {
  const existing = getTrack()
  if (existing !== null) {
    return existing
  }

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 40)
    })
    const track = getTrack()
    if (track !== null) {
      return track
    }
  }

  return getTrack()
}
