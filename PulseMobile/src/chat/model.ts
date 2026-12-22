import type { ChatMessage, MessagePage } from '../api/chats';
export const chatKeys = {
  all: ['chats'] as const,
  lists: ['chats', 'list'] as const,
  detail: (id: string) => ['chats', 'detail', id] as const,
  history: (id: string) => ['chats', 'history', id] as const,
  users: (search: string) => ['chats', 'users', search] as const,
};
export const compareSequence = (a: string, b: string) => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
export const textLength = (text: string) => Array.from(text).length;
export function mergeMessages(messages: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of messages) {
    const old = byId.get(message.Id);
    if (!old || compareSequence(message.Version, old.Version) >= 0) byId.set(message.Id, message);
  }
  return [...byId.values()].sort((a,b) => compareSequence(a.Sequence,b.Sequence));
}
export interface History { messages: ChatMessage[]; hasOlder: boolean; oldest: string | null }
export function fromPages(pages: MessagePage[]): History {
  return { messages: mergeMessages(pages.flatMap(page => page.Items)), hasOlder: pages.at(-1)?.HasOlder ?? false, oldest: pages.at(-1)?.OldestSequence ?? null };
}
// Refetch every loaded sequence, including edits and tombstones. Fetching only the
// latest page would leave stale older messages after reconnect or a burst.
export async function fetchRange(fetchPage: (before?: string) => Promise<MessagePage>, oldest?: string | null): Promise<History> {
  const pages = [await fetchPage()];
  while (oldest && pages.at(-1)!.HasOlder && pages.at(-1)!.OldestSequence && compareSequence(pages.at(-1)!.OldestSequence!, oldest) > 0) {
    const before = pages.at(-1)!.OldestSequence!;
    const next = await fetchPage(before);
    if (!next.OldestSequence || compareSequence(next.OldestSequence, before) >= 0) break;
    pages.push(next);
  }
  return fromPages(pages);
}
