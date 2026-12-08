import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// { session, user, loading, signOut } for any component under <AuthProvider>.
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
