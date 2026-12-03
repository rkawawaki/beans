import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { RECIPES, Recipe } from './data'
import { syncFromCloud } from './store'

// Daily-scrubbed recipes (written by the scheduled job) join the built-in ones before first render.
fetch('/scrubbed-recipes.json').then(r => r.ok ? r.json() : []).catch(() => []).then((x: Recipe[]) => {
  RECIPES.push(...x.filter(r => r && r.id && !RECIPES.some(y => y.id === r.id)))
  syncFromCloud().catch(() => {})
  createRoot(document.getElementById('root')!).render(<App />)
})
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => {})
