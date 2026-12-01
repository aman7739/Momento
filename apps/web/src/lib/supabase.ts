import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  (import.meta.env.MODE === 'test' ? 'test-anon-key-placeholder' : '')

if (!supabaseAnonKey) {
  console.warn(
    'Momento Warning: VITE_SUPABASE_ANON_KEY is not defined. Set it in apps/web/.env.local'
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'facefind.auth.token'
  }
})
