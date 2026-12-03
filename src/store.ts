import { useEffect, useState } from 'react'
import { SEED, State } from './data'
import { pull, pushSoon, sb } from './sync'

const KEY = 'beans.v2'
function load(): State {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s) } catch { /* private mode */ }
  return structuredClone(SEED)
}
let state = load()
const subs = new Set<() => void>()

/** Local-first store. Swap persistence for Supabase sync here without touching the UI. */
export function update(fn: (s: State) => void) {
  state = structuredClone(state)
  fn(state)
  try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.setItem(KEY + '.at', String(Date.now())) } catch { /* ignore */ }
  subs.forEach(f => f())
  pushSoon(state)
}
export function useStore(): State {
  const [, force] = useState(0)
  useEffect(() => { const f = () => force(n => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return state
}

/** On start and after sign-in, take the cloud copy if it is newer than the last local save. */
export async function syncFromCloud() {
  const r = await pull()
  if (!r) return
  const localAt = Number(localStorage.getItem(KEY + '.at') || 0)
  if (new Date(r.at).getTime() > localAt) {
    state = r.data
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
    subs.forEach(f => f())
  }
}
sb?.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN') syncFromCloud() })
