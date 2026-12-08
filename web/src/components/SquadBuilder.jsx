import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import PresetPlayers from './PresetPlayers'
import PlayerForm from './PlayerForm'
import PlayerList from './PlayerList'
import TeamSelector from './TeamSelector'
import TeamPanel from './TeamPanel'
import { getLineupStats, simulateMatch } from '../utils/teamStats'

const INITIAL_TEAMS = {
  team1: { label: 'Team 1', formationKey: '4-3-3', assignments: {} },
  team2: { label: 'Team 2', formationKey: '4-4-2', assignments: {} },
}

// Lineups are only a layout of players you already own, so they stay in this browser,
// saved per user. The players themselves live in the database through the API.
function teamsKey(userId) {
  return `matchday:teams:${userId}`
}

function loadTeams(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(teamsKey(userId)))
    if (saved?.team1 && saved?.team2) return saved
  } catch {
    // Missing or broken saved lineups: start fresh.
  }
  return INITIAL_TEAMS
}

// Drop lineup slots that point at players no longer in the squad.
function keepOnly(teams, isInSquad) {
  const next = {}
  for (const [teamId, team] of Object.entries(teams)) {
    const assignments = {}
    for (const [slotId, playerId] of Object.entries(team.assignments)) {
      if (isInSquad(playerId)) assignments[slotId] = playerId
    }
    next[teamId] = { ...team, assignments }
  }
  return next
}

// The logged-in page. Only rendered when there is a user (see SquadPage).
function SquadBuilder({ user }) {
  const [squad, setSquad] = useState([])
  const [status, setStatus] = useState('loading') // loading | error | ready
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [teams, setTeams] = useState(() => loadTeams(user.id))
  const [viewMode, setViewMode] = useState('team1')
  const [matchResult, setMatchResult] = useState(null)

  // Bumped by "Try again" to run the load again.
  const [attempt, setAttempt] = useState(0)

  // Load my squad from the API. State is only set once the request returns.
  useEffect(() => {
    let stale = false
    api
      .listMyPlayers()
      .then((players) => {
        if (stale) return
        const ids = new Set(players.map((player) => player.id))
        setSquad(players)
        setTeams((prev) => keepOnly(prev, (id) => ids.has(id)))
        setStatus('ready')
      })
      .catch((error) => {
        if (stale) return
        setLoadError(error.message)
        setStatus('error')
      })
    return () => {
      stale = true
    }
  }, [attempt])

  useEffect(() => {
    try {
      localStorage.setItem(teamsKey(user.id), JSON.stringify(teams))
    } catch {
      // Storage blocked: lineups just won't survive a reload.
    }
  }, [teams, user.id])

  // Create a player in the database. The API stamps the owner from our token;
  // we only send name, position and rating. Throws so the form can show the error.
  async function handleAddPlayer({ name, position, rating }) {
    setActionError('')
    const created = await api.createPlayer({ name, position, rating })
    setSquad((prev) => [...prev, created])
  }

  async function handleUpdatePlayer(playerId, changes) {
    setActionError('')
    try {
      const updated = await api.updatePlayer(playerId, changes)
      setSquad((prev) => prev.map((player) => (player.id === playerId ? updated : player)))
      setMatchResult(null)
      return true
    } catch (error) {
      setActionError(error.message)
      return false
    }
  }

  async function handleRemovePlayer(playerId) {
    setActionError('')
    try {
      await api.deletePlayer(playerId)
    } catch (error) {
      setActionError(error.message)
      return
    }
    setSquad((prev) => prev.filter((player) => player.id !== playerId))
    setTeams((prev) => keepOnly(prev, (id) => id !== playerId))
    setMatchResult(null)
  }

  function handleFormationChange(teamId, nextFormationKey) {
    setTeams((prev) => ({
      ...prev,
      [teamId]: { ...prev[teamId], formationKey: nextFormationKey, assignments: {} },
    }))
    setMatchResult(null)
  }

  function handleAssign(teamId, slotId, playerId) {
    setTeams((prev) => {
      const assignments = { ...prev[teamId].assignments }
      if (!playerId) {
        delete assignments[slotId]
      } else {
        assignments[slotId] = playerId
      }
      return { ...prev, [teamId]: { ...prev[teamId], assignments } }
    })
    setMatchResult(null)
  }

  const otherTeamId = { team1: 'team2', team2: 'team1' }

  const stats = {
    team1: getLineupStats(squad, teams.team1.formationKey, teams.team1.assignments),
    team2: getLineupStats(squad, teams.team2.formationKey, teams.team2.assignments),
  }

  function handleSimulate() {
    const { goalsA, goalsB } = simulateMatch(stats.team1.averageRating, stats.team2.averageRating)
    setMatchResult({ team1: goalsA, team2: goalsB })
  }

  function renderTeamPanel(teamId) {
    const opponentId = otherTeamId[teamId]
    return (
      <TeamPanel
        key={teamId}
        teamId={teamId}
        team={teams[teamId]}
        squad={squad}
        otherTeamAssignments={teams[opponentId].assignments}
        opponent={{ label: teams[opponentId].label, isComplete: stats[opponentId].isComplete }}
        matchResult={
          matchResult && { goalsFor: matchResult[teamId], goalsAgainst: matchResult[opponentId] }
        }
        onFormationChange={handleFormationChange}
        onAssign={handleAssign}
        onSimulate={handleSimulate}
      />
    )
  }

  if (status === 'loading') {
    return (
      <main className="page-message" aria-busy="true">
        <p>Loading your squad…</p>
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className="page-message">
        <div className="notice-panel" role="alert">
          <h2 className="panel-title">Couldn&apos;t load your squad</h2>
          <p>{loadError}</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setStatus('loading')
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </button>
        </div>
      </main>
    )
  }

  return (
    <>
      {actionError && (
        <div className="action-error" role="alert">
          <span>{actionError}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss"
            onClick={() => setActionError('')}
          >
            ✕
          </button>
        </div>
      )}

      <main className="app-layout">
        <section className="app-layout__sidebar">
          <PresetPlayers squad={squad} onAddPlayer={handleAddPlayer} />
          <PlayerForm onAddPlayer={handleAddPlayer} />
        </section>

        <section className="app-layout__main">
          <TeamSelector viewMode={viewMode} onChange={setViewMode} />

          {viewMode === 'both' ? (
            <div className="teams-grid">{['team1', 'team2'].map(renderTeamPanel)}</div>
          ) : (
            renderTeamPanel(viewMode)
          )}
        </section>

        <section className="app-layout__squad">
          <PlayerList
            players={squad}
            onRemovePlayer={handleRemovePlayer}
            onUpdatePlayer={handleUpdatePlayer}
          />
        </section>
      </main>
    </>
  )
}

export default SquadBuilder
