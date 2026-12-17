import { supabase } from './supabase'

// The API's address comes from the environment, never hard-coded. Strip any trailing
// slash so `${API_URL}/api/...` never becomes a double slash.
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

if (!API_URL) {
  throw new Error('Missing VITE_API_URL. Copy .env.example to .env.')
}

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

// One fetch helper for every API call.
// auth: true attaches "Authorization: Bearer <access token>" from the current session.
// auth: 'optional' attaches it only if someone is logged in (visitors send no header).
// getSession() returns the saved session and refreshes the token first if it has expired.
async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  if (auth) {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (token) headers.Authorization = `Bearer ${token}`
    else if (auth !== 'optional') throw new ApiError(401, 'Log in first.')
  }

  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    // fetch only throws when no response came back at all: offline, API down, or a CORS block.
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && auth) {
      // The API's bouncer rejected our token (expired and not refreshed, or revoked).
      // Clear the stale session locally so the app shows the login screen again.
      await supabase.auth.signOut({ scope: 'local' })
    }
    const message =
      response.status === 401
        ? 'Your session has expired. Log in again.'
        : (data?.error ?? `Request failed (${response.status})`)
    throw new ApiError(response.status, message, data?.details)
  }
  return data
}

export const api = {
  // Shared presets: no login needed.
  listPresets: () => request('/api/players?scope=presets&sort=rating&order=desc'),
  // Presets for everyone, plus your own players when logged in. Other managers' players
  // never come back: the API and RLS both filter them out.
  listVisiblePlayers: (params = '') => request(`/api/players${params}`, { auth: 'optional' }),

  // Logged-in only: the API checks the token and the owner of every row.
  listMyPlayers: () => request('/api/players/mine', { auth: true }),
  createPlayer: (player) => request('/api/players', { method: 'POST', body: player, auth: true }),
  updatePlayer: (id, changes) =>
    request(`/api/players/${id}`, { method: 'PATCH', body: changes, auth: true }),
  deletePlayer: (id) => request(`/api/players/${id}`, { method: 'DELETE', auth: true }),
}
