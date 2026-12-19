# Control Center

A personal dashboard built with plain HTML, CSS and JavaScript. [Open Control Center](https://controlcenter.mavrommatis.workers.dev/). The GitHub Pages address redirects to the protected site.

- **Overview** shows AI subscription usage and links to the income, title and remodel records.
- **Settings** lets you personalize the greeting and choose a 12- or 24-hour clock.
- **Income** groups UK and Greek records by month received and currency. Enter gross income, fees and tax withheld, then filter by income source or date range. Use the CSV export to keep a copy.

Data stays in local storage for this browser profile and site address. It does not sync across devices. Clearing site data removes your entries. Anyone using the same browser profile can see them.

## Protected deployment

The live site runs on Cloudflare Workers. The Worker authenticates every asset request, including direct requests for the Airbnb report. A successful sign-in sets a cookie that expires after 30 days.

Deploy from a local machine with access to the private report, the dashboard PDF, and the digital title-register page. Keep `Mavrommatis.compreg.pdf` and `title-register.html` next to the report so the prepare script can stage them. The register page stays out of Git.

```sh
node --test worker/*.test.mjs
node scripts/prepare-assets.mjs "/path/to/Airbnb UK income.html" "/path/to/apartment-3d"
npx wrangler deploy
```

On the first deployment, pass `--secrets-file` with a private JSON file outside the repository containing `SITE_PASSWORD` and an independent, randomly generated `SESSION_SECRET`. Subsequent deployments preserve the configured secrets. Wrangler uploads only the staged assets. The staging directory is git-ignored and the private report is never committed.

## Editing Airbnb amounts

The monthly report saves Income and Expenses edits to the protected `AIRBNB_DB` database. An edit takes precedence over the imported amount for that one cell. Saving a blank value removes the edit and restores the imported value. Enter a GBP amount or an addition or subtraction formula starting with `=`. The report saves the calculated amount and uses it to update profit.

Apply pending database migrations before deploying Worker changes.

```sh
npx wrangler d1 migrations apply controlcenter-airbnb --remote
```

## Tavros Apartment Remodel

The Remodel page links to the original studio and hotel-suite walkthroughs and renders. The prepare script stages the `boutique` and `hotel` exports from the apartment design folder alongside the report. The optional design folder argument defaults to `~/Documents/apartment-3d`. The assets stay behind site sign-in and out of Git.

## Title register

The Title page is a digital reading of the scanned HM Land Registry completion letter and official copy of the register. The prepare script stages the private `title-register.html` as `title.html`. The original scan remains available to download. Both stay behind site sign-in.

## AI subscription reset timers

The Overview dashboard reads live usage for **Claude**, **Codex**, **Antigravity**, and **Cursor**. Each card uses that product’s official logo. A local script refreshes Claude, Codex, and Antigravity from the signed-in tools on this Mac, and reads Cursor from the T3 cache when no local Cursor usage command is installed. It then stores only percentages and reset times in the protected D1 table `ai_usage`. Provider logins stay on the Mac. The hosted Worker cannot read the Mac filesystem, so the dashboard shows the last synced snapshot. If a local refresh fails, that subscription keeps its previous snapshot.

Keep the site password in a private file outside the repository, then sync:

```sh
node scripts/sync-ai-usage.mjs
```

The private file is `~/Control Center Private/ai-usage-sync.env` and contains `SITE_URL` and `SITE_PASSWORD`. A LaunchAgent reruns the same script about once a minute. Manual timer controls remain only as a fallback when no live snapshot is stored. Apply the `0003_ai_usage` migration before deploying this change.

