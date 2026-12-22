import { useEffect, useRef } from 'react';
import { registerChatWindow } from './navigation';
export function useChatWindow(visible: boolean, close: () => void, prepare?: () => Promise<void>) {
  const latest = useRef({ close,prepare }); latest.current = { close,prepare };
  useEffect(() => {
    if (!visible) return;
    return registerChatWindow({ close: () => latest.current.close(), prepare: async () => { await latest.current.prepare?.(); } });
  },[visible]);
}
