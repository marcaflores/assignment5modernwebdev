import { useAuth } from '../auth/AuthContext'
import AuthForm from '../components/AuthForm'
import SquadBuilder from '../components/SquadBuilder'

// The feature that needs a login. Visitors get an explanation and a login form instead.
// This is only the polite half: the API's bouncer and RLS are what actually refuse
// a visitor's writes (see api/src/middleware/requireAuth.ts).
function SquadPage() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <main className="page-message" aria-busy="true">
        <p>Checking your session…</p>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="page-message">
        <div className="notice-panel">
          <h2 className="panel-title">Log in to build your squad</h2>
          <p>
            Your squad is saved to your account, so you need to log in first. You can still{' '}
            <a href="#scout">browse every player</a> without an account.
          </p>
          <AuthForm />
        </div>
      </main>
    )
  }

  // key resets the builder's state if a different user logs in.
  return <SquadBuilder key={user.id} user={user} />
}

export default SquadPage
