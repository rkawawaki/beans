import { useEffect, useMemo, useRef, useState } from 'react'
import { Bean, GRINDERS, METHODS, MethodId, RECIPES, Recipe, START_CLICKS, matchScore, restLabel } from './data'
import { update, useStore } from './store'
import { sb, signIn, signOut, syncEnabled } from './sync'

const fmt = (s: number) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const daysOff = (d: string) => Math.max(0, Math.floor((Date.now() - new Date(d + 'T12:00:00').getTime()) / 864e5))
const startFor = (m: MethodId): number | null => { const r = START_CLICKS[m]; return r ? Math.round((r[0] + r[1]) / 2) : null }

type Tab = 'brew' | 'beans' | 'recipes' | 'gear'
const ICONS: Record<Tab, string> = {
  brew: 'M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z M17 9h2a2 2 0 0 1 0 5h-2 M8 3v2 M12 3v2',
  beans: 'M6 12a6 9 30 1 0 12 0a6 9 30 1 0-12 0 M8 15c3-1 5-5 8-6',
  recipes: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M9 9h6 M9 13h6',
  gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 3v3 M12 18v3 M3 12h3 M18 12h3',
}

export default function App() {
  const s = useStore()
  const tab = s.ui.tab as Tab
  const [pending, setPending] = useState<string | null>(null) // recipe id chosen elsewhere
  const [adding, setAdding] = useState(false)
  const go = (t: Tab) => { update(x => { x.ui.tab = t }); window.scrollTo(0, 0) }
  return (
    <>
      <div id="app">
        {tab === 'brew' && <Brew recipeId={pending} clearRecipe={() => setPending(null)} />}
        {tab === 'beans' && <Beans adding={adding} setAdding={setAdding} go={go} useRecipe={id => { setPending(id); update(x => { x.ui.method = RECIPES.find(r => r.id === id)!.method }); go('brew') }} />}
        {tab === 'recipes' && <Recipes use={id => { setPending(id); update(x => { x.ui.method = RECIPES.find(r => r.id === id)!.method }); go('brew') }} />}
        {tab === 'gear' && <Gear />}
      </div>
      {tab !== 'beans' && <button className="fab" aria-label="Add a bag" onClick={() => { setAdding(true); go('beans') }}>+</button>}
      <nav><div>
        {(Object.keys(ICONS) as Tab[]).map(k => (
          <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => go(k)}>
            <svg viewBox="0 0 24 24"><path d={ICONS[k]} /></svg>{k[0].toUpperCase() + k.slice(1)}
          </button>))}
      </div></nav>
    </>
  )
}

function useTimer() {
  const [run, setRun] = useState(false)
  const [e, setE] = useState(0)
  const base = useRef(0), start = useRef(0), raf = useRef(0), wake = useRef<{ release(): void } | null>(null)
  const loop = () => { setE(base.current + (performance.now() - start.current) / 1000); raf.current = requestAnimationFrame(loop) }
  const stop = () => { cancelAnimationFrame(raf.current); wake.current?.release(); wake.current = null }
  useEffect(() => stop, [])
  return {
    run, e,
    toggle() {
      if (run) { base.current = e; stop(); setRun(false) }
      else { start.current = performance.now(); setRun(true); loop(); (navigator as any).wakeLock?.request('screen').then((w: any) => { wake.current = w }).catch(() => {}) }
    },
    reset() { stop(); base.current = 0; setE(0); setRun(false) },
  }
}

function Brew({ recipeId, clearRecipe }: { recipeId: string | null; clearRecipe: () => void }) {
  const s = useStore()
  const method = s.ui.method
  const recs = RECIPES.filter(r => r.method === method)
  const [rid, setRid] = useState(recipeId ?? recs[0].id)
  const r: Recipe = recs.find(x => x.id === rid) ?? recs[0]
  const [dose, setDose] = useState(r.dose)
  const [ratio, setRatio] = useState(r.ratio)
  const [rating, setRating] = useState(0)
  const [notes, setNotes] = useState('')
  const timer = useTimer()
  const beanId = s.ui.beanId && s.beans.some(b => b.id === s.ui.beanId) ? s.ui.beanId : s.beans[0]?.id
  const bean = s.beans.find(b => b.id === beanId)
  const grinder = METHODS[method].grinder, g = GRINDERS[grinder], key = `${grinder}:${method}`
  const saved = bean?.grind[key]
  const [setting, setSetting] = useState<number | null>(saved ?? startFor(method))

  useEffect(() => { if (recipeId) { setRid(recipeId); clearRecipe() } }, [recipeId])
  useEffect(() => { setDose(r.dose); setRatio(r.ratio) }, [r.id])
  useEffect(() => { setSetting(saved ?? startFor(method)) }, [beanId, method, saved])
  useEffect(() => { if (!recs.some(x => x.id === rid)) setRid(recs[0].id) }, [method])

  const total = Math.round(dose * ratio * 10) / 10
  const cur = r.steps.reduce((c, st, i) => (timer.e >= st[0] ? i : c), 0)
  const nudge = (d: number) => setSetting(v => Math.max(0, Math.round(((v ?? 0) + d) * 10) / 10))

  const log = () => {
    update(x => {
      x.brews.unshift({ id: 'l' + Date.now(), at: new Date().toISOString(), beanId: beanId ?? '', method, grinder, recipe: r.name, dose, water: total, setting, secs: Math.round(timer.e), rating, notes })
      const b = x.beans.find(y => y.id === beanId)
      if (b) { if (setting != null) b.grind[key] = setting; b.left = Math.max(0, b.left - dose) }
    })
    timer.reset(); setRating(0); setNotes('')
  }

  return <>
    <div><h1>What are we brewing?</h1><p className="sub">{METHODS[method].gear} · {g.name}</p></div>
    <div className="chips" role="group" aria-label="Method">
      {(Object.keys(METHODS) as MethodId[]).map(k => <button key={k} className="chip" aria-pressed={k === method} onClick={() => { update(x => { x.ui.method = k }); setRid(RECIPES.find(y => y.method === k)!.id); timer.reset() }}>{METHODS[k].name}</button>)}
    </div>
    <div className="card">
      <label htmlFor="bean">Bean<select id="bean" value={beanId} onChange={e => update(x => { x.ui.beanId = e.target.value })}>
        {s.beans.map(b => <option key={b.id} value={b.id}>{b.name} · {daysOff(b.roast)}d off roast</option>)}</select></label>
      <label htmlFor="rec">Recipe<select id="rec" value={r.id} onChange={e => setRid(e.target.value)}>
        {recs.map(x => <option key={x.id} value={x.id}>{x.name} ({x.by})</option>)}</select></label>
    </div>
    <div className="card">
      <div className="row between"><h3>Dose</h3>
        <div className="stepper"><button aria-label="Less coffee" onClick={() => setDose(d => Math.max(1, d - 1))}>−</button>
          <span className="big" style={{ minWidth: '3.2ch', textAlign: 'center' }}>{dose}</span>
          <button aria-label="More coffee" onClick={() => setDose(d => d + 1)}>+</button></div></div>
      <div className="grid2">
        <div className="stat"><b>{total}g</b><span>{method === 'espresso' ? 'Yield out' : 'Water'}</span></div>
        <div className="stat"><b>{r.temp}°</b><span>Temp</span></div>
        <div className="stat"><b>1:{ratio}</b><span>Ratio</span></div>
        <div className="stat"><b>{setting ?? '—'}</b><span>{g.unit} · {saved != null ? 'yours' : 'not set yet'}</span></div>
      </div>
      <div className="row">
        <button className="btn ghost sm" onClick={() => nudge(-g.step)}>Finer −{g.step}</button>
        <button className="btn ghost sm" onClick={() => nudge(g.step)}>Coarser +{g.step}</button>
        <button className="btn ghost sm" onClick={() => setRatio(x => Math.max(1, Math.round((x - 0.5) * 10) / 10))}>Ratio −.5</button>
        <button className="btn ghost sm" onClick={() => setRatio(x => Math.round((x + 0.5) * 10) / 10)}>+.5</button>
      </div>
      <p className="note">{r.note}{saved == null ? ` ${g.name} setting saves to this bean when you log a brew.` : ''}</p>
    </div>
    <div className="card">
      <div className="row between"><span className="big">{fmt(timer.e)}</span>
        <div className="row"><button className="btn" onClick={timer.toggle}>{timer.run ? 'Pause' : 'Start'}</button><button className="btn ghost" onClick={timer.reset}>Reset</button></div></div>
      <div className="list" style={{ gap: 4 }}>
        {r.steps.map((st, i) => <div key={i} className={'step' + (timer.run && i === cur ? ' now' : '') + (timer.e > 0 && i < cur ? ' done' : '')}>
          <span className="t">{fmt(st[0])}</span><span>{st[2]}</span><span className="num">{Math.round(st[1] * total)}g</span></div>)}
      </div>
    </div>
    <div className="card">
      <h3>Log this cup</h3>
      <div className="row between"><span className="note">Rating</span>
        <div className="stars" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map(i => <button key={i} className={i <= rating ? 'on' : ''} aria-label={`${i} stars`} onClick={() => setRating(i)}>★</button>)}</div></div>
      <label htmlFor="notes">Notes<textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Taste, tweaks for next time" /></label>
      <button className="btn" onClick={log}>Save brew and grind</button>
    </div>
    <h2>Recent</h2>
    <div className="list">{s.brews.slice(0, 3).map(l => <div className="item" key={l.id}>
      <div className="row between"><b>{s.beans.find(b => b.id === l.beanId)?.name ?? 'Bean'}</b><span className="num">{'★'.repeat(l.rating)}</span></div>
      <span className="note num">{METHODS[l.method].name} · {l.dose}g / {l.water}g · {l.setting ?? '—'} {GRINDERS[l.grinder].unit} · {fmt(l.secs)}{l.example ? ' · example' : ''}</span>
      {l.notes && <span className="note">{l.notes}</span>}</div>)}</div>
  </>
}

function Beans({ adding, setAdding, go, useRecipe }: { adding: boolean; setAdding: (b: boolean) => void; go: (t: Tab) => void; useRecipe: (id: string) => void }) {
  const s = useStore()
  const [f, setF] = useState({ name: '', roaster: '', origin: '', process: '', roast: new Date().toISOString().slice(0, 10), grams: '250' })
  const q = encodeURIComponent
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = () => {
    if (!f.name.trim()) return
    const g = Number(f.grams) || 250, id = 'b' + Date.now()
    update(x => { x.beans.unshift({ id, name: f.name.trim(), roaster: f.roaster, origin: f.origin, process: f.process, roast: f.roast, grams: g, left: g, grind: {} }); x.ui.beanId = id })
    setAdding(false); setF({ ...f, name: '' })
  }
  return <>
    <div className="row between"><h1>Beans</h1><button className="btn sm" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add bag'}</button></div>
    {adding && <div className="card"><h3>New bag</h3>
      <label htmlFor="nb-n">Name<input id="nb-n" value={f.name} onChange={set('name')} placeholder="Guji Natural" /></label>
      <label htmlFor="nb-r">Roaster<input id="nb-r" value={f.roaster} onChange={set('roaster')} /></label>
      <div className="grid2"><label htmlFor="nb-o">Origin<input id="nb-o" value={f.origin} onChange={set('origin')} /></label><label htmlFor="nb-p">Process<input id="nb-p" value={f.process} onChange={set('process')} /></label></div>
      <div className="grid2"><label htmlFor="nb-d">Roast date<input id="nb-d" type="date" value={f.roast} onChange={set('roast')} /></label><label htmlFor="nb-g">Bag grams<input id="nb-g" type="number" inputMode="numeric" value={f.grams} onChange={set('grams')} /></label></div>
      <button className="btn" onClick={save}>Save bag</button></div>}
    <div className="list">{s.beans.map((b: Bean) => {
      const key = `${b.roaster} ${b.name}`
      return <div className="card" key={b.id}>
        <div className="row between"><h3>{b.name}</h3>{b.example && <span className="tag ex">Example</span>}</div>
        <p className="sub" style={{ margin: 0 }}>{[b.roaster, b.origin, b.process].filter(Boolean).join(' · ')}</p>
        <div className="grid2"><div className="stat"><b>{daysOff(b.roast)}d</b><span>Off roast · {restLabel(daysOff(b.roast))}</span></div><div className="stat"><b>{b.left}g</b><span>Left of {b.grams}g</span></div></div>
        <div className="row">{(Object.keys(METHODS) as MethodId[]).map(m => { const gr = METHODS[m].grinder, v = b.grind[`${gr}:${m}`]
          return <span key={m} className={'tag' + (v != null ? ' ok' : '')}>{METHODS[m].name} {v ?? '–'}</span> })}</div>
        {(() => { const m = RECIPES.map(r => ({ r, s: matchScore(b, r) })).filter(x => x.s > 0).sort((p, q) => q.s - p.s).slice(0, 3)
          return m.length > 0 && <div className="list" style={{ gap: 6 }}><span className="note">Recipes that fit this bean</span>
            {m.map(({ r }) => <button key={r.id} className="chip" style={{ textAlign: 'left' }} onClick={() => useRecipe(r.id)}>{METHODS[r.method].name}: {r.name}</button>)}</div> })()}
        <div className="row"><span className="note">Find recipes:</span>
          <a className="link" target="_blank" rel="noopener" href={`https://www.reddit.com/search/?q=${q(key + ' recipe')}`}>Reddit</a>
          <a className="link" target="_blank" rel="noopener" href={`https://www.reddit.com/r/pourover/search/?q=${q(b.name + ' ' + b.origin)}&restrict_sr=1`}>r/pourover</a>
          <a className="link" target="_blank" rel="noopener" href={`https://www.google.com/search?q=${q(key + ' brew recipe')}`}>Web</a></div>
        <div className="row"><button className="btn ghost sm" onClick={() => { update(x => { x.ui.beanId = b.id }); go('brew') }}>Brew this</button>
          <button className="btn ghost sm" onClick={() => update(x => { x.beans = x.beans.filter(y => y.id !== b.id) })}>Remove</button></div>
      </div>
    })}</div>
  </>
}

function Recipes({ use }: { use: (id: string) => void }) {
  return <>
    <div><h1>Recipes</h1><p className="sub">Scale any recipe by dose on the Brew tab.</p></div>
    {(Object.keys(METHODS) as MethodId[]).map(m => <div key={m} style={{ display: 'contents' }}>
      <h2>{METHODS[m].name}</h2>
      <div className="list">{RECIPES.filter(r => r.method === m).map(r => <button className="item" key={r.id} onClick={() => use(r.id)}>
        <div className="row between"><b>{r.name}</b><span className="tag">{r.src === 'sample' ? 'Known recipe' : r.src === 'scrubbed' ? 'Scrubbed' : 'Starter'}</span></div>
        <span className="note">{r.by} · <span className="num">{r.dose}g · 1:{r.ratio} · {r.temp}°</span></span></button>)}</div></div>)}
    <p className="note">Recipes here are written from memory of the well-known methods. Check them against the original source before trusting exact numbers. Daily scrubbed recipes will appear here once the job is connected.</p>
  </>
}

function Gear() {
  const gear = useMemo(() => [
    ['Profitec Move', 'Espresso machine'], [GRINDERS.comandante.name, 'Hand grinder · pour-over'], [GRINDERS.sculptor.name, 'Electric grinder · espresso'],
    ['Hario V60', 'Brewer'], ['Hario Switch', 'Brewer'], ['AeroPress', 'Brewer']], [])
  return <>
    <div><h1>Gear</h1></div>
    <div className="list">{gear.map(([n, k]) => <div className="item" key={n}><b>{n}</b><span className="note">{k}</span></div>)}</div>
    {syncEnabled && <SyncCard />}
    <h2>Comandante starting clicks</h2>
    <div className="card">{Object.entries(START_CLICKS).map(([m, v]) => <div className="row between" key={m}><span>{METHODS[m as MethodId].name}</span><span className="num">{v![0]} to {v![1]}</span></div>)}
      <p className="note">Rough guesses to dial in from. Your logged settings per bean replace these. The 064S has no guess: set it once per bean and it is remembered.</p></div>
  </>
}

function SyncCard() {
  const [email, setEmail] = useState('')
  const [who, setWho] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { sb!.auth.getUser().then(r => setWho(r.data.user?.email ?? null)) }, [])
  return <div className="card"><h3>Sync</h3>
    {who ? <><p className="note">Signed in as {who}. Changes sync to your account.</p>
      <button className="btn ghost sm" onClick={() => signOut().then(() => setWho(null))}>Sign out</button></>
    : <><label htmlFor="sync-email">Email<input id="sync-email" type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <button className="btn" onClick={() => signIn(email).then(r => setMsg(r.error ? r.error.message : 'Check your email for the sign-in link.'))}>Email me a sign-in link</button>
      {msg && <p className="note">{msg}</p>}</>}
  </div>
}
