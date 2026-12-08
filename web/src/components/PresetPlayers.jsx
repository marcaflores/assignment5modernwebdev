import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { POSITIONS } from '../data/formations'

// A preset counts as added when the squad already has a player with the same name and position.
function isInSquad(squad, preset) {
  return squad.some((player) => player.name === preset.name && player.position === preset.position)
}

// Quick-add list. The presets are the seeded players nobody owns, read from the API.
// Adding one creates your own copy in the database.
function PresetPlayers({ squad, onAddPlayer }) {
  const [presets, setPresets] = useState([])
  const [status, setStatus] = useState('loading')
  const [positionFilter, setPositionFilter] = useState('ALL')
  const [addingId, setAddingId] = useState(null)
  const [error, setError] = useState('')

  // Bumped by "Try again" to run the effect again.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    api
      .listPresets()
      .then((data) => {
        if (stale) return
        setPresets(data)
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
  }, [attempt])

  async function handleAdd(preset) {
    setAddingId(preset.id)
    setError('')
    try {
      await onAddPlayer({ name: preset.name, position: preset.position, rating: preset.rating })
    } catch (addError) {
      setError(addError.message)
    } finally {
      setAddingId(null)
    }
  }

  const visiblePresets =
    positionFilter === 'ALL'
      ? presets
      : presets.filter((player) => player.position === positionFilter)

  return (
    <div className="preset-players">
      <div className="player-list__header">
        <h2 className="panel-title">Quick Add</h2>
        <select
          className="filter-select"
          value={positionFilter}
          onChange={(event) => setPositionFilter(event.target.value)}
          aria-label="Filter quick-add players by position"
        >
          <option value="ALL">All positions</option>
          {POSITIONS.map((pos) => (
            <option key={pos} value={pos}>
              {pos}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}

      {status === 'loading' && <p className="empty-state">Loading players…</p>}
      {status === 'error' && (
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => {
            setStatus('loading')
            setError('')
            setAttempt((n) => n + 1)
          }}
        >
          Try again
        </button>
      )}

      {status === 'ready' && (
        <ul className="preset-players__items">
          {visiblePresets.map((player) => {
            const alreadyAdded = isInSquad(squad, player)
            const adding = addingId === player.id

            return (
              <li key={player.id} className="preset-card">
                <span className={`position-badge position-badge--${player.position}`}>
                  {player.position}
                </span>
                <div className="preset-card__info">
                  <p className="preset-card__name">{player.name}</p>
                  <p className="player-card__rating">OVR {player.rating}</p>
                </div>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={alreadyAdded || addingId !== null}
                  onClick={() => handleAdd(player)}
                >
                  {alreadyAdded ? 'Added' : adding ? 'Adding…' : 'Add'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default PresetPlayers
