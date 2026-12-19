# Control Center

A personal dashboard built with plain HTML, CSS and JavaScript. [Open Control Center](https://controlcenter.mavrommatis.workers.dev/). The GitHub Pages address redirects to the protected site.

- **Overview** starts with editable example tasks and shortcuts. Check tasks off, filter or sort them, and use the three-dot button to edit or delete. Hover or focus a shortcut to reveal its edit button. On touchscreens the pencil is always visible.
- **Settings** lets you personalize the greeting and choose a 12- or 24-hour clock.
- **Income** groups UK and Greek records by month received and currency. Enter gross income, fees and tax withheld, then filter by income source or date range. Use the CSV export to keep a copy.

Data stays in local storage for this browser profile and site address. It does not sync across devices. Clearing site data removes your entries. Anyone using the same browser profile can see them.

## Protected deployment

The live site runs on Cloudflare Workers. The Worker authenticates every asset request, including direct requests for the Airbnb report. A successful sign-in sets a cookie that expires after 30 days.

Deploy from a local machine with access to the private report, the dashboard PDF, the digital title-register page, and the Saxon Drive folder. Keep `Mavrommatis.compreg.pdf`, `title-register.html`, and `saxon-drive` next to the report so the prepare script can stage them. The register page and the Saxon Drive files stay out of Git.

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

The Remodel page links to two 3D walkthroughs: the apartment as it is now and the latest planned remodel. The prepare script stages the `current` and `fitted` exports from the apartment design folder alongside the report. When a newer design replaces `fitted`, change its `source` in the script. Both use the same viewer, kept in the `walkthrough` folder beside the designs, with the controls of the Saxon Drive walkthrough: photos, 3D, floor plan, gallery and room map. After changing a model, run `node walkthrough/build.mjs current --bake` or `node walkthrough/build.mjs remodel --bake` there to rebuild it. The optional design folder argument defaults to `~/Documents/apartment-3d`. The assets stay behind site sign-in and out of Git.

## Saxon Drive

The Saxon page links to the house walkthrough, which is now [its own site](https://72-saxon-drive-particulars.mavrommatis.workers.dev/) with its own [repository](https://github.com/cynicalthought/72-Saxon-Drive-Particulars). The prepare script stages `saxon.html`, its stills, and the photograph gallery from the private `saxon-drive` folder beside the Airbnb report. Those files stay behind site sign-in and out of Git. The gallery loads thumbnails until a photograph is opened.

## Title register

The Title page is a digital reading of the scanned HM Land Registry completion letter and official copy of the register. The prepare script stages the private `title-register.html` as `title.html`. The original scan remains available to download. Both stay behind site sign-in.

## AI subscription reset timers

The Overview dashboard includes a 4-subscription monitor (**Claude**, **Codex**, **Antigravity**, and **Cursor**) with live countdown timers, quick cooldown presets, relative duration parsing (such as `4h 45m`), and exact reset date/time entry. Timer states persist in the protected D1 database (`ai_timers`) behind site sign-in via `/api/ai-timers`.
