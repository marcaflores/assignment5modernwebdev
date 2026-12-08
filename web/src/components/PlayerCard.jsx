import { useState } from 'react'

// One player in your squad: edit the rating (PATCH) or remove the player (DELETE).
// The API refuses both for a player you don't own; this card only ever shows your own.
function PlayerCard({ player, onRemove, onUpdate }) {
  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(player.rating)
  const [busy, setBusy] = useState(false)

  async function handleSave(event) {
    event.preventDefault()
    setBusy(true)
    const ok = await onUpdate(player.id, { rating })
    setBusy(false)
    if (ok) setEditing(false)
  }

  async function handleRemove() {
    setBusy(true)
    await onRemove(player.id)
    setBusy(false)
  }

  return (
    <li className="player-card">
      <span className={`position-badge position-badge--${player.position}`}>
        {player.position}
      </span>
      <div className="player-card__info">
        <p className="player-card__name">{player.name}</p>
        {editing ? (
          <form className="player-card__edit" onSubmit={handleSave}>
            <label>
              <span className="visually-hidden">Rating for {player.name}</span>
              <input
                type="number"
                min={1}
                max={99}
                required
                value={rating}
                onChange={(event) => setRating(Number(event.target.value))}
              />
            </label>
            <button type="submit" className="link-button" disabled={busy}>
              Save
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setRating(player.rating)
                setEditing(false)
              }}
            >
              Cancel
            </button>
          </form>
        ) : (
          <p className="player-card__rating">
            OVR {player.rating}{' '}
            <button
              type="button"
              className="link-button"
              aria-label={`Edit rating for ${player.name}`}
              onClick={() => {
                setRating(player.rating)
                setEditing(true)
              }}
            >
              Edit
            </button>
          </p>
        )}
      </div>
      <button
        type="button"
        className="icon-button"
        aria-label={`Remove ${player.name}`}
        disabled={busy}
        onClick={handleRemove}
      >
        ✕
      </button>
    </li>
  )
}

export default PlayerCard
