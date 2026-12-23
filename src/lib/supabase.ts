import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createLoginFetch } from './login-product'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, { global: { fetch: createLoginFetch() } })

export function createClient() {
  return supabase
}
