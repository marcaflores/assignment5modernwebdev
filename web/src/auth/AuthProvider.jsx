import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { AuthContext } from './AuthContext'

// Holds the logged-in session for the whole app.
function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  // True until the saved session has been checked, so a refresh never flashes "logged out".
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 1. On load: restore the session supabase-js saved in localStorage (survives a refresh).
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    // 2. Stay in sync afterwards: log in, log out, token refresh, or another tab logging out.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  const value = {
    session,
    user: session?.user ?? null,
    loading,
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export default AuthProvider
