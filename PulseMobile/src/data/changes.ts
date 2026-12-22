/** Successful domain commands notify the cache independently of any screen. */
const listeners = new Set<(family: string) => void>();
export function subscribeDataChanges(listener: (family: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function publishDataChange(family: string) {
  listeners.forEach(listener => listener(family));
}

export function affectedFamilies(family: string): string[] {
  switch (family) {
    case 'clients': return ['clients', 'requests', 'experiences'];
    case 'requests': return ['requests', 'experiences', 'clients'];
    case 'additional_works':
    case 'experiences': return ['experiences', 'reports', 'requests', 'clients'];
    case 'reports':
    case 'worker_report_infos':
    case 'worker_downtimes':
    case 'downtimes': return ['reports', 'experiences'];
    case 'workers': return ['workers', 'experiences', 'requests', 'clients'];
    case 'worker_skips': return ['experiences', 'workers'];
    case 'checklists':
    case 'checklist_templates': return ['experiences'];
    default: return [];
  }
}
