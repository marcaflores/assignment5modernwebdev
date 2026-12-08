import { useEffect } from 'react'
import { useAuth } from '../auth/AuthContext'
import AuthForm from '../components/AuthForm'

function goToSquad() {
  window.location.hash = 'squad'
}

function LoginPage() {
  const { user, loading } = useAuth()

  // Already logged in (or just logged in): go straight to the squad.
  useEffect(() => {
    if (!loading && user) goToSquad()
  }, [user, loading])

  return (
    <main className="page-message">
      <div className="notice-panel">
        <AuthForm onDone={goToSquad} />
      </div>
    </main>
  )
}

export default LoginPage
