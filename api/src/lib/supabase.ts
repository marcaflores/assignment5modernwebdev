import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types.js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable');
}

// Passing the generated Database type makes every query typed: column names,
// row shapes and the GK/DEF/MID/FWD enum are all checked by TypeScript.
// The service role key bypasses RLS, so this client must only ever run on the server.
export const supabase = createClient<Database>(url, serviceKey, {
  auth: { persistSession: false },
});
