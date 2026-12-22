import type { HubConnection } from '@microsoft/signalr';
import type { ChatEvent } from '../api/chats';
type Listener = (name: string, event?: ChatEvent) => void;
const listeners = new Set<Listener>();
let connection: HubConnection | null = null;
export function attachChatConnection(value: HubConnection) { connection = value; return () => { if (connection === value) connection = null; }; }
export function emitChatEvent(name: string, event?: ChatEvent) { listeners.forEach(fn => fn(name,event)); }
export function subscribeChatEvents(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export async function setActiveChat(installationId: string, chatId: string | null) {
  if (connection?.state === 'Connected') await connection.invoke('SetActiveChat', installationId, chatId);
}
