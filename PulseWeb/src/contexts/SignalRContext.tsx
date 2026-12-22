import { createContext, useContext, useState, useEffect, useRef, useCallback, type ReactNode } from 'react'
import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { useAuth } from './AuthContext'
import { getStoredToken } from '../api/auth'
import { setSignalRConnectionId } from '../api/client'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateBusiness, invalidateChanges } from '../queries/runtime'
import type { ChatSignal, ChatSignalKind } from '../api/chats'

export type RealtimeAction = 'created' | 'updated' | 'deleted'

export interface EntityChangeEvent {
  entityType: string
  action: RealtimeAction
  entityId?: number
  date?: string
  clientId?: number
  requestId?: number
  workerId?: number
  initiatorConnectionId?: string | null
}

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected'

type ListenerCallback = (event: EntityChangeEvent) => void

interface SignalRContextValue {
  status: ConnectionStatus
  connectionId: string | null
  subscribe: (callback: ListenerCallback) => () => void
  subscribeChat: (callback: (kind: ChatSignalKind, event: ChatSignal) => void) => () => void
}

const SignalRContext = createContext<SignalRContextValue | undefined>(undefined)

export function SignalRProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { isAuthenticated } = useAuth()
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')
  const [connectionId, setConnectionId] = useState<string | null>(null)
  const connectionRef = useRef<HubConnection | null>(null)
  const listenersRef = useRef<Set<ListenerCallback>>(new Set())
  const chatListeners = useRef(new Set<(kind: ChatSignalKind, event: ChatSignal) => void>())
  const subscribeChat = useCallback((callback: (kind: ChatSignalKind, event: ChatSignal) => void) => {
    chatListeners.current.add(callback)
    return () => { chatListeners.current.delete(callback) }
  }, [])

  const subscribe = useCallback((callback: ListenerCallback) => {
    listenersRef.current.add(callback)
    return () => {
      listenersRef.current.delete(callback)
    }
  }, [])

  useEffect(() => {
    let isCancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let flushTimer: ReturnType<typeof setTimeout> | undefined
    const pendingTypes = new Set<string>()
    let failures = 0
    if (!isAuthenticated) {
      if (connectionRef.current) {
        connectionRef.current.stop().catch(() => {})
        connectionRef.current = null
      }
      setStatus('disconnected')
      setConnectionId(null)
      setSignalRConnectionId(null)
      return
    }

    const connection = new HubConnectionBuilder()
      .withUrl('/hubs/pulse', {
        accessTokenFactory: () => getStoredToken() || '',
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(LogLevel.Warning)
      .build()

    connectionRef.current = connection

    for (const kind of ['ChatChanged', 'ChatReadChanged', 'ChatAccessChanged'] as const) {
      connection.on(kind, (event: ChatSignal) => {
        if (isCancelled) return
        chatListeners.current.forEach(listener => listener(kind, event))
      })
    }

    connection.on('ReceiveEntityChange', (event: EntityChangeEvent) => {
      if (isCancelled) return
      pendingTypes.add(event.entityType)
      if (!flushTimer) flushTimer = setTimeout(() => {
        flushTimer = undefined
        const types = [...pendingTypes]
        pendingTypes.clear()
        void invalidateChanges(queryClient, types)
      }, 150)
      listenersRef.current.forEach(listener => {
        try {
          listener(event)
        } catch (err) {
          console.error('Error in SignalR event listener:', err)
        }
      })
    })

    connection.onreconnecting(() => {
      if (isCancelled) return
      setStatus('reconnecting')
    })

    connection.onreconnected((newConnectionId) => {
      if (isCancelled) return
      const connId = newConnectionId || connection.connectionId || null
      setStatus('connected')
      setConnectionId(connId)
      setSignalRConnectionId(connId)
      failures = 0
      void invalidateBusiness(queryClient)
    })

    connection.onclose(() => {
      if (isCancelled) return
      setStatus('disconnected')
      setConnectionId(null)
      setSignalRConnectionId(null)
      scheduleStart()
    })

    function scheduleStart() {
      if (isCancelled || retryTimer || !navigator.onLine) return
      const delay = [2000, 5000, 10000, 30000][Math.min(failures++, 3)]
      retryTimer = setTimeout(() => { retryTimer = undefined; void start() }, delay)
    }
    async function start() {
      if (isCancelled || !navigator.onLine || connection.state !== 'Disconnected') return
      setStatus('connecting')
      try {
        await connection.start()
        if (!isCancelled) {
          const connId = connection.connectionId || null
          setStatus('connected')
          setConnectionId(connId)
          setSignalRConnectionId(connId)
          failures = 0
          void invalidateBusiness(queryClient)
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('SignalR connection failed to start:', err)
          setStatus('disconnected')
          setConnectionId(null)
          setSignalRConnectionId(null)
          scheduleStart()
        }
      }
    }
    const onOnline = () => { if (retryTimer) clearTimeout(retryTimer); retryTimer = undefined; void start() }
    window.addEventListener('online', onOnline)
    void start()

    return () => {
      isCancelled = true
      window.removeEventListener('online', onOnline)
      if (retryTimer) clearTimeout(retryTimer)
      if (flushTimer) clearTimeout(flushTimer)
      void connection.stop().catch(() => {})
      if (connectionRef.current === connection) {
        connectionRef.current = null
      }
      setStatus('disconnected')
      setConnectionId(null)
      setSignalRConnectionId(null)
    }
  }, [isAuthenticated, queryClient])

  return (
    <SignalRContext.Provider value={{ status, connectionId, subscribe, subscribeChat }}>
      {children}
    </SignalRContext.Provider>
  )
}

export function useSignalR() {
  const ctx = useContext(SignalRContext)
  if (!ctx) throw new Error('useSignalR must be used within SignalRProvider')
  return ctx
}
