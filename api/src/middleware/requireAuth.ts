import type { RequestHandler } from 'express';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError } from '../lib/httpError.js';

// What the bouncer attaches to a request it lets through.
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email?: string };
      accessToken?: string;
    }
  }
}

// The bouncer. Runs before every protected route:
// 1. The request must carry "Authorization: Bearer <token>".
// 2. The token must be a genuine, unexpired Supabase access token for a signed-in user.
// Anything else (no header, a made-up token, an expired token) is a 401, never a 2xx or a 500.
//
// getClaims vs getUser (see README, "getClaims instead of getUser"):
// - getUser(token) sends the token to Supabase Auth on every request and gets the user back.
// - getClaims(token) checks the token's signature right here, using the project's public
//   signing key (ES256, fetched once from Supabase's JWKS endpoint and cached), and checks
//   the expiry. No round trip per request, so it is faster. The trade-off: a token stays
//   valid until it expires (about an hour) even if the user logs out or is deleted meanwhile,
//   because nobody asks the Auth server. (With an old HS256 project it falls back to getUser.)
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) {
    throw new HttpError(401, 'Log in first: missing "Authorization: Bearer <token>" header');
  }
  const token = match[1];

  let result;
  try {
    result = await supabaseAdmin.auth.getClaims(token);
  } catch {
    // A token so malformed that verification itself threw is still just a bad token.
    throw new HttpError(401, 'Invalid or expired token, log in again');
  }
  const { data, error } = result;

  if (error && isAuthRetryableFetchError(error)) {
    // Supabase was unreachable (fetching the signing keys failed): our outage, not the caller's.
    throw new HttpError(503, 'Could not reach the auth server, try again');
  }

  const claims = data?.claims;
  // sub is the user id. role must be "authenticated": a token for the anon role has no user.
  if (error || !claims?.sub || claims.role !== 'authenticated') {
    throw new HttpError(401, 'Invalid or expired token, log in again');
  }

  // The owner of anything this request creates comes from here, never from the body.
  req.user = { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : undefined };
  req.accessToken = token;
  next();
};

// For read routes that visitors may also use (the shared presets). No Authorization header:
// carry on as a visitor. A header that is present must be valid, exactly as in requireAuth,
// so a made-up token is still a 401 rather than being quietly treated as a visitor.
export const optionalAuth: RequestHandler = async (req, res, next) => {
  if (!req.get('authorization')) {
    next();
    return;
  }
  await requireAuth(req, res, next);
};
