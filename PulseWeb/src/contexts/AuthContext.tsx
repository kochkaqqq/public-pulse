import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { authApi, storeTokens, clearTokens, getStoredToken, getStoredRefreshToken, TOKEN_KEY, synchronizeAuthSession } from '../api/auth'
import { jwtDecode } from 'jwt-decode'
import { v4 as uuidv4 } from 'uuid'

export interface AuthUser {
  adminId: number
  login: string
  roles: string[]
}

interface AuthContextValue {
  sessionId: string
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (login: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function decodeToken(token: string): AuthUser | null {
  try {
    const payload = jwtDecode<Record<string, unknown>>(token)
    const adminId = Number(payload['adminId'])
    const login = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] as string
    const rolesClaim = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']
    const roles = Array.isArray(rolesClaim) ? rolesClaim : rolesClaim ? [rolesClaim] : []
    if (!adminId || !login) return null
    return { adminId, login, roles: roles as string[] }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionId, setSessionId] = useState(() => uuidv4())
  const [user, setUser] = useState<AuthUser | null>(() => {
    const token = getStoredToken()
    return token ? decodeToken(token) : null
  })
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const token = getStoredToken()
    const refreshToken = getStoredRefreshToken()
    if (token && refreshToken) {
      const decoded = decodeToken(token)
      if (decoded) {
        setUser(decoded)
      } else {
        clearTokens()
        setUser(null)
      }
    }
    setIsLoading(false)
  }, [])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY && event.key !== null) return
      const token = getStoredToken()
      const next = token ? decodeToken(token) : null
      if (JSON.stringify(next) === JSON.stringify(user)) return
      synchronizeAuthSession()
      setUser(next)
      setSessionId(uuidv4())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [user])

  const login = useCallback(async (login: string, password: string) => {
    const res = await authApi.login(login, password)
    const decoded = decodeToken(res.accessToken)
    if (!decoded) throw new Error('Failed to decode token')
    storeTokens(res.accessToken, res.refreshToken)
    setUser(decoded)
    setSessionId(uuidv4())
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setUser(null)
    setSessionId(uuidv4())
  }, [])

  return (
    <AuthContext.Provider value={{ sessionId, user, isAuthenticated: !!user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
