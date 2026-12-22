import React, { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { chatsApi } from '../api/chats';
import { getSessionEpoch } from '../api/client';
import { useToast } from '../components/ToastProvider';
import { ChatButton } from './ui';
import { chatKeys } from './model';
export function ExperienceChatButton({ id }: { id:number }) {
  const [busy,setBusy] = useState(false); const running = useRef(false);
  const router = useRouter(); const client = useQueryClient(); const toast = useToast();
  const open = async () => {
    if (running.current) return;
    running.current = true; setBusy(true); const epoch = getSessionEpoch();
    try {
      const chat = await chatsApi.experience(id);
      if (epoch !== getSessionEpoch()) return;
      client.setQueryData(chatKeys.detail(chat.Id),chat);
      void client.invalidateQueries({ queryKey:chatKeys.lists });
      router.push({ pathname:'/chat/[id]',params:{ id:chat.Id } });
    } catch (error) { if (epoch === getSessionEpoch()) toast.error('Чат',String(error)); }
    finally { running.current = false; if (epoch === getSessionEpoch()) setBusy(false); }
  };
  return <ChatButton title={busy ? 'Открытие…' : 'Чат'} disabled={busy} onPress={() => { void open(); }} />;
}
