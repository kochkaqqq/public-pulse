export interface WorkerTimes {
  timeStart: string | null
  timeEnd: string | null
}

export function changedWorkerTimes(
  workerIds: number[], current: Record<number, WorkerTimes>, original: Record<number, WorkerTimes>,
) {
  return workerIds.flatMap(workerId => {
    const times = current[workerId] ?? { timeStart: null, timeEnd: null }
    const before = original[workerId] ?? { timeStart: null, timeEnd: null }
    return times.timeStart === before.timeStart && times.timeEnd === before.timeEnd
      ? [] : [{ workerId, ...times }]
  })
}
