import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../auth/AuthContext'
import { POSITIONS } from '../data/formations'

// Open to everyone: visitors see the shared presets; a logged-in manager also sees
// their own players. Other managers' players are private and never shown.
function ScoutPage() {
  const { user } = useAuth()
  const [players, setPlayers] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [position, setPosition] = useState('ALL')
  const [sort, setSort] = useState('rating')

  // Bumped by "Try again" to run the effect again.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Ignore a response that arrives after the filters changed again.
    let stale = false
    const params = new URLSearchParams({ sort, order: sort === 'name' ? 'asc' : 'desc' })
    if (position !== 'ALL') params.set('position', position)

    api
      .listVisiblePlayers(`?${params}`)
      .then((data) => {
        if (stale) return
        setPlayers(data)
        setStatus('ready')
      })
      .catch((loadError) => {
        if (stale) return
        setError(loadError.message)
        setStatus('error')
      })

    return () => {
      stale = true
    }
  }, [position, sort, attempt, user?.id])

  function retry() {
    setStatus('loading')
    setError('')
    setAttempt((n) => n + 1)
  }

  function ownerLabel(player) {
    if (player.user_id === null) return 'Preset'
    if (user && player.user_id === user.id) return 'Yours'
    // Shouldn't happen: the API never returns other managers' players.
    return 'Another manager'
  }

  return (
    <main className="scout-page">
      <div className="scout-panel">
        <div className="player-list__header">
          <h2 className="panel-title">Scout Players ({players.length})</h2>
          <div className="scout-panel__filters">
            <select
              className="filter-select"
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              aria-label="Filter by position"
            >
              <option value="ALL">All positions</option>
              {POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
            <select
              className="filter-select"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort players"
            >
              <option value="rating">Best rating</option>
              <option value="name">Name</option>
              <option value="created_at">Newest</option>
            </select>
          </div>
        </div>

        <p className="scout-panel__intro">
          The shared presets{user ? ', plus your own players' : ''}. Each manager&apos;s players are
          private: nobody else can see or change them.
          {!user && (
            <>
              {' '}
              <a href="#login">Log in</a> to build your own squad.
            </>
          )}
        </p>

        {status === 'loading' && <p className="empty-state">Loading players…</p>}

        {status === 'error' && (
          <div role="alert">
            <p className="form-message form-message--error">{error}</p>
            <button type="button" className="btn btn--outline" onClick={retry}>
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && players.length === 0 && (
          <p className="empty-state">No players match.</p>
        )}

        {status === 'ready' && players.length > 0 && (
          <ul className="scout-grid">
            {players.map((player) => {
              const owner = ownerLabel(player)
              return (
                <li key={player.id} className="preset-card">
                  <span className={`position-badge position-badge--${player.position}`}>
                    {player.position}
                  </span>
                  <div className="preset-card__info">
                    <p className="preset-card__name">{player.name}</p>
                    <p className="player-card__rating">OVR {player.rating}</p>
                  </div>
                  <span className={`owner-tag owner-tag--${owner === 'Yours' ? 'mine' : 'other'}`}>
                    {owner}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </main>
  )
}

export default ScoutPage
