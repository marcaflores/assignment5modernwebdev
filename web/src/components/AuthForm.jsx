import { useState } from 'react'
import { supabase } from '../lib/supabase'

// Log in / sign up with email and password through Supabase Auth.
// On success, onAuthStateChange in AuthProvider picks up the new session.
function AuthForm({ initialMode = 'login', onDone }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const isSignUp = mode === 'signup'

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    const credentials = { email: email.trim(), password }
    const { data, error: authError } = isSignUp
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials)

    setBusy(false)
    if (authError) {
      setError(authError.message)
      return
    }
    if (isSignUp && !data.session) {
      // Happens when "Confirm email" is turned on in the Supabase project.
      setNotice('Account created. Check your email to confirm it, then log in.')
      setMode('login')
      return
    }
    setPassword('')
    onDone?.()
  }

  function switchMode() {
    setMode(isSignUp ? 'login' : 'signup')
    setError('')
    setNotice('')
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <h2 className="panel-title">{isSignUp ? 'Create an account' : 'Log in'}</h2>

      <label className="field">
        <span className="field__label">Email</span>
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>

      <label className="field">
        <span className="field__label">Password</span>
        <input
          type="password"
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          required
          minLength={6}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {isSignUp && <span className="field__hint">At least 6 characters.</span>}
      </label>

      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="form-message form-message--success" role="status">
          {notice}
        </p>
      )}

      <button type="submit" className="btn btn--primary" disabled={busy}>
        {busy ? 'Please wait…' : isSignUp ? 'Sign up' : 'Log in'}
      </button>

      <p className="auth-form__switch">
        {isSignUp ? 'Already have an account?' : 'New here?'}{' '}
        <button type="button" className="link-button" onClick={switchMode}>
          {isSignUp ? 'Log in' : 'Create an account'}
        </button>
      </p>
    </form>
  )
}

export default AuthForm
