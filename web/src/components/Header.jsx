import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'

const NAV = [
  { page: 'squad', label: 'My Squad' },
  { page: 'scout', label: 'Scout Players' },
]

function Header({ page }) {
  const { user, loading, signOut } = useAuth()
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light')
  const isDark = theme === 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // Ignore — the theme just will not be remembered next visit.
    }
  }, [theme])

  return (
    <header className="app-header">
      <div className="app-header__top">
        <div className="app-header__brand">
          <span className="app-header__crest" aria-hidden="true">⚽</span>
          <div>
            <h1>Matchday Builder</h1>
            <p>Build your squad, pick a formation, set the lineup.</p>
          </div>
        </div>
        <div className="app-header__actions">
          <button
            type="button"
            className="theme-toggle"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
          >
            <span aria-hidden="true">{isDark ? '☀️' : '🌙'}</span>
          </button>
        </div>
      </div>

      <div className="app-header__bar">
        <nav className="app-nav" aria-label="Pages">
          {NAV.map((item) => (
            <a
              key={item.page}
              href={`#${item.page}`}
              className={`app-nav__link ${page === item.page ? 'app-nav__link--active' : ''}`}
              aria-current={page === item.page ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Who is logged in. Hidden while the saved session is still being restored. */}
        <div className="app-user" aria-live="polite">
          {loading ? null : user ? (
            <>
              <span className="app-user__email" title={user.email}>
                Signed in as <strong>{user.email}</strong>
              </span>
              <button type="button" className="btn btn--header" onClick={signOut}>
                Log out
              </button>
            </>
          ) : (
            <a href="#login" className="btn btn--header">
              Log in / Sign up
            </a>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
