// Daily recipe scrub: read feeds, keep posts that look like recipes, have Claude
// extract structured recipes, merge into public/scrubbed-recipes.json (deduped, newest first).
// Needs ANTHROPIC_API_KEY. Sources that fail are skipped so one outage never blocks the run.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const OUT = new URL('../public/scrubbed-recipes.json', import.meta.url)
const SOURCES = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url), 'utf8')).sources
const KEY = process.env.ANTHROPIC_API_KEY
const MODEL = process.env.SCRUB_MODEL || 'claude-haiku-5-5'
const UA = 'beans-personal-recipe-reader/0.1 (personal use)'
const METHODS = ['espresso', 'v60', 'switch', 'aeropress']

const ents = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
const decode = s => ents(ents(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

export function parseAtom(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const e = m[1]
    const get = t => (e.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || ''
    return { title: decode(get('title')), text: decode(get('content')), url: (e.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '' }
  })
}
// Cheap pre-filter so we only pay to extract posts with real numbers in them.
export const looksLikeRecipe = p => /\b\d{1,3}\s?(g|grams)\b/i.test(p.title + ' ' + p.text) && /(ratio|bloom|pour|dose|brew|grind|temp|°|\bml\b|\bsec|\bmin)/i.test(p.title + ' ' + p.text)

async function extract(post, source) {
  const prompt = `From this coffee forum post, extract ONE brew recipe if the poster clearly shares one. Reply with JSON only, no prose.
Schema: {"recipe":null} or {"recipe":{"method":"espresso|v60|switch|aeropress","name":string,"dose_g":number,"ratio":number (water or yield per 1g coffee),"temp_c":number|null,"steps":[{"t_sec":number,"water_g_cumulative":number,"label":string}],"note":string,"bean_hint":string|null}}
Use null recipe for other methods, questions, gear talk, or missing numbers. Do not invent numbers.

TITLE: ${post.title}
BODY: ${post.text.slice(0, 3500)}`
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 800, messages: [{ role: 'user', content: prompt }] }),
  })
  if (!r.ok) throw new Error(`claude ${r.status}`)
  const txt = (await r.json()).content?.[0]?.text ?? ''
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1))
  const x = j.recipe
  if (!x || !METHODS.includes(x.method) || !(x.dose_g > 0) || !(x.ratio > 0)) return null
  const total = x.dose_g * x.ratio
  return {
    id: 's-' + Buffer.from(post.url).toString('base64url').slice(-16), method: x.method, name: String(x.name).slice(0, 80),
    by: source.label, src: 'scrubbed', dose: x.dose_g, ratio: Math.round(x.ratio * 10) / 10, temp: x.temp_c ?? 93,
    steps: (x.steps?.length ? x.steps : [{ t_sec: 0, water_g_cumulative: total, label: 'Brew' }]).map(s => [s.t_sec, Math.min(1, s.water_g_cumulative / total), String(s.label)]),
    note: String(x.note || '').slice(0, 240), url: post.url, beanHint: x.bean_hint ?? null, fetchedAt: new Date().toISOString().slice(0, 10),
  }
}

async function main() {
  if (!KEY) throw new Error('Set ANTHROPIC_API_KEY')
  const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : []
  const seen = new Set(existing.map(r => r.url))
  const added = []
  for (const s of SOURCES) {
    try {
      const res = await fetch(s.url, { headers: { 'user-agent': UA } })
      if (!res.ok) { console.warn(`skip ${s.id}: HTTP ${res.status}`); continue }
      for (const p of parseAtom(await res.text()).filter(looksLikeRecipe)) {
        if (!p.url || seen.has(p.url)) continue
        seen.add(p.url)
        try { const r = await extract(p, s); if (r) added.push(r) } catch (e) { console.warn(`extract failed: ${e.message}`) }
      }
    } catch (e) { console.warn(`skip ${s.id}: ${e.message}`) }
  }
  const all = [...added, ...existing].slice(0, 300)
  writeFileSync(OUT, JSON.stringify(all, null, 1) + '\n')
  console.log(`added ${added.length}, total ${all.length}`)
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) main().catch(e => { console.error(e.message); process.exit(1) })
