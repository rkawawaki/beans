# Beans

Personal coffee app for daily use on iPhone: brew timer with dose scaling, beans with per-grinder settings,
recipes, gear, and a daily scrub of community recipes. Installable web app (Add to Home Screen).

## Run
    npm install
    npm run dev      # open on your phone via the printed network URL
    npm run build

Data is stored on the device (localStorage) for now. Hosting and sync are next.

## Daily recipe pull
A scheduled Claude task (set up in the Claude app, runs on your existing plan, no API key) searches the web once a day
for well-regarded V60, Switch, AeroPress and espresso recipes and appends them to `public/scrubbed-recipes.json`.
The app shows them in the Recipes tab as "Scrubbed" and uses them for bean matching. Every entry keeps its source URL.

## Grinders
Espresso uses the Timemore Sculptor 064S (dial). Pour-over methods use the Comandante C40 Nitro Blade (clicks).
Settings are saved per bean and method.

## Hosting and sync (Vercel + Supabase)
1. Supabase: create a project, run `db/schema.sql` in the SQL editor, enable email sign-in, and add your site URL
   under Authentication > URL Configuration.
2. Vercel: import this repo. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (project URL and anon key from Supabase settings). Deploy.
3. On your iPhone open the Vercel URL in Safari, Share > Add to Home Screen, then sign in under Gear > Sync.
Without those variables the app runs local-only and hides the Sync card.
