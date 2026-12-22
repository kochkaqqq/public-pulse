/** Identity alone is insufficient: a second login by the same worker is a new session. */
export function isQueueOperationCurrent({ alive, startedEpoch, currentEpoch, ownerId, itemWorkerId, itemId, queuedIds }: {
  alive: boolean; startedEpoch: number; currentEpoch: number; ownerId?: number;
  itemWorkerId: number; itemId: string; queuedIds: readonly string[];
}): boolean {
  return alive && startedEpoch === currentEpoch && ownerId === itemWorkerId && queuedIds.includes(itemId);
}
