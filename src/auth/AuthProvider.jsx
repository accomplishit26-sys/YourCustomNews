import { useCallback, useMemo, useState } from 'react'
import { AuthContext } from './auth-context.js'

const STORAGE_KEY = 'news-app-auth'

function getStoredAuth() {
  const storedValue = localStorage.getItem(STORAGE_KEY)

  if (!storedValue) {
    return { token: '', user: null }
  }

  try {
    return JSON.parse(storedValue)
  } catch {
    return { token: '', user: null }
  }
}

export function AuthProvider({ children }) {
  const [{ token, user }, setAuthState] = useState(getStoredAuth)

  const setSession = useCallback((session) => {
    const nextState = {
      token: session.token,
      user: session.user,
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
    setAuthState(nextState)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setAuthState({ token: '', user: null })
  }, [])

  const value = useMemo(
    () => ({
      token,
      user,
      setSession,
      logout,
    }),
    [logout, setSession, token, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
