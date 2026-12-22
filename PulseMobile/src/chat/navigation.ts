// Shared by native sheets and push routing. Snapshot handlers only after native
// pickers return, so the flush includes their final local media changes.
type WindowHandler = { prepare: () => Promise<void>; close: () => void };
const windows = new Set<WindowHandler>();
const listeners = new Set<() => void>();
let nativeOperations = 0;
export let activeChatId: string | null = null;
export function setVisibleChat(id: string | null) { activeChatId = id; }
export function hasChatOverlay() { return windows.size > 0 || nativeOperations > 0; }
export function subscribeOverlays(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function changed() { listeners.forEach(fn => fn()); }
export function registerChatWindow(handler: WindowHandler) { windows.add(handler); changed(); return () => { windows.delete(handler); changed(); }; }
export function beginNativeOperation() { nativeOperations++; changed(); return () => { nativeOperations--; changed(); }; }
export async function prepareChatNavigation(isCurrent: () => boolean) {
  while (nativeOperations && isCurrent()) await new Promise(resolve => setTimeout(resolve,100));
  if (!isCurrent()) return false;
  const current = [...windows];
  for (const window of current) { await window.prepare(); if (!isCurrent()) return false; }
  current.forEach(window => window.close());
  return true;
}
