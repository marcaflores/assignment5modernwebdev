import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types.js';

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!url || !secretKey || !publishableKey) {
  throw new Error(
    'Missing SUPABASE_URL, SUPABASE_SECRET_KEY or SUPABASE_PUBLISHABLE_KEY environment variable',
  );
}

// Server code never needs to remember a session between requests.
const serverAuth = { persistSession: false, autoRefreshToken: false };

// Secret key client. It bypasses RLS, so it is used for one job only: asking Supabase
// Auth whose token a request carries (see middleware/requireAuth.ts). It never touches table data.
// The secret key lives only in the API's environment, never in the site or the repo.
export const supabaseAdmin = createClient<Database>(url, secretKey, { auth: serverAuth });

// Publishable key client with no user: the "anon" role. RLS lets anon read players and
// nothing else, so public GET routes use this.
export const supabasePublic = createClient<Database>(url, publishableKey, { auth: serverAuth });

// A client that acts as the logged-in user. Postgres sees the user's JWT, so auth.uid()
// is their id and the RLS policies in supabase/schema.sql apply to every write.
// That is the second lock behind the API's own owner checks.
export function supabaseForUser(accessToken: string) {
  return createClient<Database>(url!, publishableKey!, {
    auth: serverAuth,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}
