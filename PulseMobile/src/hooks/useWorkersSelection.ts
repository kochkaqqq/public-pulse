import { workersApi } from '../api/workers';
import { useFetch } from './useFetch';

/** Shared by profile, schedule header and picker; auth continues owning the identity. */
export function useWorkersSelection(enabled = true) {
  return useFetch(signal => workersApi.getDTOList(signal), ['workers', 'selection'], enabled);
}
