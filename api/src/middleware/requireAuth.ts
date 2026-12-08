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
// 2. Supabase Auth must confirm the token belongs to a real, signed-in user.
// Anything else (no header, a made-up token, an expired token) is a 401, never a 2xx or a 500.
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) {
    throw new HttpError(401, 'Log in first: missing "Authorization: Bearer <token>" header');
  }
  const token = match[1];

  // getUser sends the token to Supabase Auth, which checks the signature and expiry and
  // returns the user it belongs to. A token we cannot verify comes back as an error.
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error && isAuthRetryableFetchError(error)) {
    // Supabase itself was unreachable: that is our outage, not the caller's fault.
    throw new HttpError(503, 'Could not reach the auth server, try again');
  }
  if (error || !data.user) {
    throw new HttpError(401, 'Invalid or expired token, log in again');
  }

  // The owner of anything this request creates comes from here, never from the body.
  req.user = { id: data.user.id, email: data.user.email };
  req.accessToken = token;
  next();
};
