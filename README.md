# Matchday Builder: Full-Stack (CSC 436 Project 5)

A soccer squad builder with real accounts. Sign up, log in, and build a squad that is saved to your account: quick-add players from a shared pool or create your own, edit their ratings, set two lineups on the pitch, and simulate a match. Your players are private: no other user can see, change or delete them, through the site, the API, or Supabase directly.

The React site (Project 2's Matchday Builder) talks to my own Express + Supabase API (Project 4's SoccerStarsFC). Supabase Auth handles accounts. The API checks every token, and Row Level Security enforces ownership a second time in the database.

**Track:** A (Row Level Security)

| | Live URL | Folder |
|---|---|---|
| Site | [matchday-builder.vercel.app](https://matchday-builder.vercel.app) | [`web/`](web) |
| API | https://soccer-stars-fc.vercel.app (health: [`/api/health`](https://soccer-stars-fc.vercel.app/api/health)) | [`api/`](api) |

## Who can see what: your data is private

- **Your players are private.** Only you can read, edit or delete the players you create. To anyone else they don't exist: asking for one by id gets a **404**, and lists never include them. This holds through the API and through Supabase's side door (RLS select policy).
- **The presets are shared and read-only.** The 30 seeded players have no owner (`user_id` is null). Anyone, including visitors, can read them; nobody can change them (403).
- **Scout Players** shows the presets to visitors, and the presets plus your own players when you're logged in.
- **My Squad needs a login.** It is a "My Items" view: it lists only your own players, from `GET /api/players/mine`. Visitors see "Log in to build your squad" and a login form. Hiding the page is only the polite half; the API and RLS are what refuse.

## How auth works

A line-by-line tour of this section is in [`docs/walkthrough.md`](docs/walkthrough.md).

1. **Password → session.** The site calls `supabase.auth.signUp` / `signInWithPassword` with the publishable key. Supabase returns a session holding a short-lived access token (a JWT, about 1 hour) and a refresh token. supabase-js saves it in localStorage.
2. **Survives a refresh.** [`AuthProvider`](web/src/auth/AuthProvider.jsx) calls `getSession()` on load to restore the saved session, then `onAuthStateChange()` keeps it in sync (log in, log out, token refresh). The header shows who is logged in.
3. **Token → API.** [`api.js`](web/src/lib/api.js) sends `Authorization: Bearer <access token>` on every write and on `GET /api/players/mine`.
4. **The bouncer.** [`requireAuth`](api/src/middleware/requireAuth.ts) runs before every protected route. A missing header, a made-up token or an expired token gets a **401**. Otherwise it verifies the token with `auth.getClaims(token)` and puts the user's id (the token's `sub` claim) on `req.user`. A token whose payload was edited, or one with no signature, fails the signature check and gets a 401 too.
5. **Owner from the token.** `POST` inserts `user_id: req.user.id`. The body may only contain `name`, `position` and `rating`; a `user_id` in the body is rejected with a 400.

## Bonus: `getClaims` instead of `getUser`

The bouncer uses `getClaims`, not `getUser`. Both answer "whose token is this?", but in different ways:

| | `getUser(token)` | `getClaims(token)` (what I use) |
|---|---|---|
| How it checks | Sends the token to Supabase Auth on **every** request; the server looks the user up | Checks the token's **signature and expiry right in my API**, using my project's public signing key |
| Network | One round trip to Supabase per request | None per request: the public key (JWKS) is fetched once and cached |
| Speed | Slower | Faster |
| Logged out / deleted user | Rejected immediately (the server knows) | Token still accepted until it expires (about 1 hour) |
| Returns | The full user record from the database | The claims inside the token: `sub` (user id), `email`, `role`, `exp` |

This works because my Supabase project signs tokens with an **asymmetric ES256 key**: Supabase signs with a private key that never leaves Supabase, and anyone can check the signature with the public key. Changing even one character of the token (for example swapping the user id) breaks the signature. With an old symmetric HS256 project, `getClaims` can't verify locally and falls back to calling `getUser`.

The trade-off is acceptable here: access tokens are short-lived (about an hour), and the bouncer also requires `role` to be `authenticated`, so an anonymous token can't pass. If the app needed instant revocation (banning a user mid-session), `getUser` would be the better choice.

## Enforcement path (three locks)

For `PUT`, `PATCH` and `DELETE /api/players/:id`:

1. **Bouncer:** no valid token → 401.
2. **API owner check:** the row is looked up first, as the user. Missing or someone else's (invisible to you) → **404**; a preset → **403**. The row is not touched.
3. **Row Level Security:** the write itself runs as the user (a Supabase client created with the publishable key plus the user's token), and also filters on `user_id = req.user.id`. Postgres applies the policies in [`api/supabase/schema.sql`](api/supabase/schema.sql), so even a bug in the API couldn't change another user's row.

RLS also guards Supabase's "side door": the publishable key is public, so anyone can call Supabase's REST API directly and skip my API. The policies there are:

| Action | Who | Rule |
|---|---|---|
| select | anon, authenticated | `user_id is null or auth.uid() = user_id` (presets + your own) |
| insert | authenticated | `auth.uid() = user_id` |
| update | authenticated | `auth.uid() = user_id` before **and** after (can't give a row away) |
| delete | authenticated | `auth.uid() = user_id` |

Visitors (anon) have no insert, update or delete policy, so they can't write at all.

[`api/requests/attacker-test.http`](api/requests/attacker-test.http) runs the attacks by hand through the API and through the side door: no token, a made-up token, and one user's real token trying to read, edit and delete another user's row. Every attack should fail. [`api/scripts/attacker-check.mjs`](api/scripts/attacker-check.mjs) runs the same attacks automatically with two test accounts and prints PASS/FAIL:

```bash
cd api
node scripts/attacker-check.mjs .env https://soccer-stars-fc.vercel.app
```

Against the live API, every check passes: 30 checks, including reading another user's row (API and side door), a tampered token and an unsigned `alg: none` token. Vercel's firewall blocks the unsigned one with a 403 before it even reaches the API; locally the bouncer answers 401.

## CORS

[`corsConfig.ts`](api/src/middleware/corsConfig.ts) reads an allow list from `CORS_ORIGINS` (comma-separated). An origin on the list gets `Access-Control-Allow-Origin` set to that exact origin; any other origin gets no CORS headers, so the browser blocks the response. The list is my live site plus `http://localhost:5173` for development. There is no `*`. Trailing slashes are stripped because the browser's `Origin` header never has one. Preflight allows `Content-Type` and `Authorization`, since the site sends JSON and the bearer token.

## Environment variables

Names only; values live in `.env` files (git-ignored) and in each Vercel project's settings.

| Project | Variable | Public? | What it is |
|---|---|---|---|
| Site (`web/`) | `VITE_API_URL` | public | The API's address, no trailing slash |
| Site | `VITE_SUPABASE_URL` | public | Supabase project URL |
| Site | `VITE_SUPABASE_PUBLISHABLE_KEY` | public | Supabase publishable key; it can only do what RLS allows |
| API (`api/`) | `SUPABASE_URL` | public | Supabase project URL |
| API | `SUPABASE_SECRET_KEY` | **secret** | Bypasses RLS. Used only by the bouncer's Supabase client (`getClaims`); it never touches table data. Never in a `VITE_` variable, the repo, or the site |
| API | `SUPABASE_PUBLISHABLE_KEY` | public | Used for visitors' preset reads and for per-user clients that RLS applies to (Track A) |
| API | `CORS_ORIGINS` | public | Allowed origins, comma-separated, no trailing slashes |
| API | `PORT` | – | Local only, defaults to 3000 |

`VITE_` values are pasted into the JavaScript when Vite builds the site, so anyone can read them in DevTools. That's fine for the publishable key, and it's why the secret key can never go there.

## Run it locally

Requires Node 20+ and a Supabase project.

**Database (once):** in the Supabase SQL editor, run [`api/supabase/schema.sql`](api/supabase/schema.sql) on a new project, or [`api/supabase/p5-owners-and-rls.sql`](api/supabase/p5-owners-and-rls.sql) then [`api/supabase/p5-private-reads.sql`](api/supabase/p5-private-reads.sql) on the existing Project 4 database. In Authentication → Sign In / Providers → Email, turn off **Confirm email**.

**API** (http://localhost:3000):

```bash
cd api
npm install
cp .env.example .env      # fill in the values
npm run dev
```

**Site** (http://localhost:5173), in a second terminal:

```bash
cd web
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3000
npm run dev
```

## API endpoints

| Method | Path | Login | Notes |
|---|---|---|---|
| GET | `/api/health` | no | `{ "status": "ok" }`, without touching the database |
| GET | `/api/health/db` | no | One tiny read: `{ "database": "reachable" }`, or 503 if Supabase is down |
| GET | `/api/players` | optional | Presets, plus your own players if you send a token. Query: `scope=presets`, `position`, `minRating`, `sort` (`name`, `rating`, `created_at`), `order` |
| GET | `/api/players/mine` | yes | The logged-in user's players |
| GET | `/api/players/:id` | optional | A preset or your own player; 404 if missing or someone else's |
| POST | `/api/players` | yes | Body `{ name, position, rating }`; owner comes from the token. 201 |
| PUT | `/api/players/:id` | yes, owner | All three fields. 404 if missing or someone else's, 403 for a preset |
| PATCH | `/api/players/:id` | yes, owner | Any of the fields |
| DELETE | `/api/players/:id` | yes, owner | Returns the deleted row |

Errors are always JSON: `{ "error": "message" }`, with a `details` array for validation errors. Status codes: 400 bad input, 401 no or bad token, 403 a preset you can't change, 404 not found or not yours, 503 database unreachable. A 500 only means a bug. More examples are in [`api/requests/players.http`](api/requests/players.http).

## Deploy

Two Vercel projects, each deployed from its folder with the Vercel CLI. They aren't connected to GitHub, so a push does not deploy; only `npx vercel --prod` does:

```bash
cd api && npx vercel --prod     # then set the API variables on vercel.com and redeploy
cd web && npx vercel --prod     # then set the VITE_ variables and redeploy
```

Changed a `VITE_` variable? Redeploy the site. Changed `CORS_ORIGINS`? Redeploy the API.

**Keeping the database awake.** Free Supabase projects pause after 7 days with no activity, and a paused project makes every API call fail (the API answers 503). [`api/vercel.json`](api/vercel.json) sets up a Vercel cron job that calls `/api/health/db` once a day, so the project always has recent activity. If it ever does pause, restore it from the Supabase dashboard.

## Project structure

```
api/                         Express 5 + TypeScript + Supabase (Vercel serverless)
  src/index.ts               middleware order: logger → CORS → JSON → routes → 404 → errors
  src/middleware/requireAuth.ts   the bouncer
  src/middleware/corsConfig.ts    CORS allow list
  src/routes/players.ts      owner-filtered reads, protected writes, owner checks
  src/lib/supabase.ts        secret, public, and per-user Supabase clients
  supabase/schema.sql        table, RLS policies, seed data
  requests/                  REST Client collections, including the attacker test
web/                         React 19 + Vite
  src/auth/                  session provider (getSession + onAuthStateChange)
  src/lib/api.js             fetch helper that adds the bearer token
  src/pages/                 My Squad (login required), Scout Players (presets + yours), Login
  src/components/            squad builder, pitch, lineups, forms
```
