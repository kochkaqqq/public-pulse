import { useAuth } from '../contexts/AuthContext'
import { SignalRProvider } from '../contexts/SignalRContext'
import { SessionQueryProvider } from './SessionQueryProvider'
import App from '../App'
import { ChatSessionProvider } from '../components/chat/ChatSession'

export function SessionApp() {
  const { sessionId } = useAuth()
  return <SessionQueryProvider key={sessionId}>
    <SignalRProvider>
      <ChatSessionProvider>
        <App />
      </ChatSessionProvider>
    </SignalRProvider>
  </SessionQueryProvider>
}
