# Code walkthrough: auth flow and enforcement path

A guided tour for the Project 5 code walkthrough. It follows one request from the login form to the database, with the exact file and line for each step.

## 1. Password → session (site)

| Step | Where | What happens |
|---|---|---|
| Log in / sign up | [`AuthForm.jsx:24-25`](../web/src/components/AuthForm.jsx#L24-L25) | `signUp` or `signInWithPassword` sends the email and password to **Supabase Auth**, never to my API. The publishable key identifies the project. |
| Session saved | (supabase-js) | Supabase returns an **access token** (a JWT, about 1 hour) and a **refresh token**. supabase-js stores them in localStorage and refreshes the access token before it expires. |
| Restore on load | [`AuthProvider.jsx:13`](../web/src/auth/AuthProvider.jsx#L13) | `getSession()` reads the saved session, so a refresh keeps you logged in. `loading` stays true until this answers, so the page never flashes "logged out". |
| Stay in sync | [`AuthProvider.jsx:19`](../web/src/auth/AuthProvider.jsx#L19) | `onAuthStateChange()` fires on log in, log out and token refresh, and when another tab logs out. |
| Login gate | [`SquadPage.jsx:19`](../web/src/pages/SquadPage.jsx#L19) | No user → "Log in to build your squad". This is only the polite half; it isn't security. |

## 2. Token → API (site)

| Step | Where | What happens |
|---|---|---|
| Address | [`api.js`](../web/src/lib/api.js) | `VITE_API_URL` is pasted into the build by Vite. It isn't hard-coded. |
| Attach token | [`api.js:27-30`](../web/src/lib/api.js#L27-L30) | `getSession()` gives the current (refreshed) access token, sent as `Authorization: Bearer <token>`. |
| Rejected token | [`api.js:50`](../web/src/lib/api.js#L50) | If the API answers 401, the site clears the local session, so the login screen comes back. |

## 3. CORS (API, before any route)

| Step | Where | What happens |
|---|---|---|
| Allow list | [`corsConfig.ts:7`](../api/src/middleware/corsConfig.ts#L7) | `CORS_ORIGINS` is split on commas and trailing slashes are removed. If it's missing, only `http://localhost:5173` is allowed. Never `*`. |
| Order | [`index.ts:12`](../api/src/index.ts#L12) | CORS runs before the routes, so the browser's preflight `OPTIONS` request is answered there. It allows `Content-Type` and `Authorization`. |

CORS is a **browser** rule: it decides which websites may read the API's responses. It doesn't stop curl or REST Client, which is why the bouncer and RLS exist.

## 4. The bouncer (API)

[`requireAuth.ts`](../api/src/middleware/requireAuth.ts) runs before every protected route:

1. **Line 30:** the header must look like `Bearer <token>`, otherwise **401**.
2. **Line 38:** `getClaims(token)` checks the token's **ES256 signature** with Supabase's public key, and checks the expiry. A made-up, edited, unsigned or expired token fails, which is a **401**. If verification itself crashes, that's also a 401, never a 500.
3. **Line 52:** the token must have a user id (`sub`) and `role: authenticated`.
4. **Line 57:** `req.user = { id: claims.sub, ... }`. Every owner check below uses this id. It comes from Supabase's signature, not from anything the caller typed.

**`optionalAuth` (line 65)** is the bouncer's relaxed twin, used on read routes. With no header you're a visitor and see only the presets. A header that *is* sent must be valid, so a made-up token is still a 401.

**getClaims vs getUser:** getUser asks the Supabase server on every request. getClaims verifies the signature locally, so it's faster with no round trip. The catch is that a token stays usable until it expires (about 1 hour), even after log out. The README has the full table.

## 5. Routes and owner checks (API)

[`players.ts`](../api/src/routes/players.ts):

| Request | Who | Lines | Enforcement |
|---|---|---|---|
| `GET /api/players`, `GET /:id` | anyone (token optional) | 28 (`visiblePlayers`) | Visitors get only presets. With a token: presets + **your own** players. Someone else's player is a **404**. |
| `GET /mine` | logged in | 82-86 | Only rows where `user_id = req.user.id`. |
| `POST /` | logged in | 106-113 | The body may only have `name`, `position`, `rating` ([`validation/players.ts:4`](../api/src/validation/players.ts#L4)); a `user_id` in the body is a 400. The owner is **stamped** from `req.user.id` (line 113). |
| `PUT`, `PATCH`, `DELETE /:id` | owner only | 124-129, 143, 162, 180 | `assertOwner` looks the row up first, as you: missing or someone else's → **404** (you can't see it), a preset → **403**, and the row is not touched. The write then also filters `.eq('user_id', req.user.id)`. |

## 6. Row Level Security: the second lock (database, Track A)

[`supabase.ts`](../api/src/lib/supabase.ts) has three clients:

| Client | Key | Used for | RLS? |
|---|---|---|---|
| `supabaseAdmin` (line 20) | secret | Only the bouncer's `getClaims` | bypasses RLS, but never touches table data |
| `supabasePublic` (line 24) | publishable | Visitors' reads (presets only) | yes, as `anon` |
| `supabaseForUser(token)` (line 29) | publishable + the user's token | Logged-in reads, every write, `/mine` | yes, as that user: `auth.uid()` is their id |

The policies in [`schema.sql:21-28`](../api/supabase/schema.sql#L21-L28):
- **select:** presets (`user_id is null`) or your own (`auth.uid() = user_id`). Another user's rows are invisible.
- **insert:** only if `auth.uid() = user_id`.
- **update:** only your rows, and you can't change the owner to someone else (`using` + `with check`).
- **delete:** only your rows.
- **anon:** no write policy at all.

**Why both locks?** The publishable key is public (anyone can read it in DevTools), so anyone can skip my API and call Supabase's REST API directly: the "side door". RLS is what stops that. And if my API ever had a bug, RLS would still refuse.

## 7. Keys: public vs secret

- **Public:** `VITE_` values are pasted into the JavaScript, so anyone can read them. That's fine for the URL and the publishable key, because RLS limits what they can do.
- **Secret:** `SUPABASE_SECRET_KEY` bypasses RLS. It exists only in `api/.env` (git-ignored) and in the API's Vercel settings. It's never in a `VITE_` variable, the repo, or the site.

## Questions you might get

- **"What stops me reading or editing your player with my own token?"** To me your player is invisible: the API answers 404 (step 5). Through the side door, RLS makes the update match 0 rows (step 6).
- **"Where does the owner come from?"** `req.user.id` from the verified token ([`players.ts:95`](../api/src/routes/players.ts#L113)), never the body.
- **"Why a 401 and not a 500 for a fake token?"** The bouncer turns every verification failure into a 401 ([`requireAuth.ts:36-54`](../api/src/middleware/requireAuth.ts#L36-L54)). A 500 would mean my server crashed.
- **"403 or 404?"** Someone else's player is a 404, the same as a missing one, so an attacker can't even learn that it exists. A 403 is only for the shared presets, which everyone can see but nobody can change.
- **"Is reading public or private?"** Private: you only ever see the shared presets and your own players, enforced by the API filter and the RLS select policy. Visitors see only the presets.
- **"Why a CORS allow list and not `*`?"** Only my site (and localhost for development) should call the API from a browser. With `*`, any website could use my API from its visitors' browsers.
- **"What happens after an hour?"** supabase-js refreshes the token automatically. If that fails, the API answers 401 and the site logs you out.
- **"How do you prove it?"** Run `node scripts/attacker-check.mjs .env https://soccer-stars-fc.vercel.app` in `api/`. It runs 30 checks, including reads, through the API and through the side door.
