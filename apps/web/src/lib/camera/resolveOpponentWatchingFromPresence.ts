/**
 * Presence only lists users with a confirmed camera. A watcher who is not
 * streaming is omitted — keep the prior WatchStart/WatchStop value in that case.
 */
export const resolveOpponentWatchingFromPresence = (
  opponentEntry: { viewerWatching: boolean } | undefined,
  previousWatching: boolean,
): boolean => {
  if (opponentEntry === undefined) {
    return previousWatching
  }
  return opponentEntry.viewerWatching
}
