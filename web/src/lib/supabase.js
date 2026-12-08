import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.')
}

// The publishable key is safe in the browser: on its own it can only do what the
// Row Level Security policies allow an anonymous visitor to do (read players).
// supabase-js saves the session in localStorage and refreshes the token before it expires.
export const supabase = createClient(url, publishableKey)
