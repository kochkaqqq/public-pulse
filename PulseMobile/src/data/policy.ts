/** Shared query/connection retry policy: never retry cancellation or validation errors. */
export function isTransientError(error: unknown): boolean {
  const value = error as { name?: string; status?: number; statusCode?: number } | null | undefined;
  if (value?.name === 'AbortError') return false;
  const status = value?.status ?? value?.statusCode;
  return status === undefined || status === 0 || status === 408 || status === 429 || status >= 500;
}
export function retryDelay(failures: number): number {
  return [2000, 5000, 10000, 30000][Math.min(failures, 3)];
}
