import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { State } from './data'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const syncEnabled = !!(url && anon)
export const sb: SupabaseClient | null = syncEnabled ? createClient(url!, anon!) : null

/** Last-write-wins, whole-document sync. Fine for one person on a couple of devices. */
export async function pull(): Promise<{ data: State; at: string } | null> {
  if (!sb) return null
  const { data: u } = await sb.auth.getUser()
  if (!u.user) return null
  const { data } = await sb.from('user_state').select('data,updated_at').eq('user_id', u.user.id).maybeSingle()
  return data ? { data: data.data as State, at: data.updated_at as string } : null
}
let timer: ReturnType<typeof setTimeout> | undefined
export function pushSoon(state: State) {
  if (!sb) return
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const { data: u } = await sb.auth.getUser()
    if (u.user) await sb.from('user_state').upsert({ user_id: u.user.id, data: state, updated_at: new Date().toISOString() })
  }, 1500)
}
export const signIn = (email: string) => sb!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } })
export const signOut = () => sb!.auth.signOut()
