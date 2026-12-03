# Beans

Personal coffee app for daily use on iPhone: brew timer with dose scaling, beans with per-grinder settings,
recipes, gear, and a daily scrub of community recipes. Installable web app (Add to Home Screen).

## Run
    npm install
    npm run dev      # open on your phone via the printed network URL
    npm run build

Data is stored on the device (localStorage) for now. Hosting and sync are next.

## Daily recipe scrub
`scripts/scrub.mjs` reads the feeds in `scripts/sources.json` (Reddit RSS needs no credentials), keeps posts that
look like recipes, has Claude extract structured recipes, and merges them into `public/scrubbed-recipes.json`,
which the Recipes tab shows as "Scrubbed". Run `ANTHROPIC_API_KEY=... npm run scrub`.
`.github/workflows/daily-scrub.yml` runs it daily; add the `ANTHROPIC_API_KEY` repository secret to enable it.

## Grinders
Espresso uses the Timemore Sculptor 064S (dial). Pour-over methods use the Comandante C40 Nitro Blade (clicks).
Settings are saved per bean and method.
