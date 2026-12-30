# Control Center

A personal dashboard built with plain HTML, CSS and JavaScript. [Open Control Center](https://controlcenter.mavrommatis.workers.dev/). The GitHub Pages address redirects to the protected site.

- **Overview** shows AI subscription usage and UK Airbnb totals for the current April to March year.
- **Settings** lets you personalize the greeting and choose a 12- or 24-hour clock.
- **CVs** offers PDF downloads for different job applications.
- **Airbnb** shows monthly UK income and expenses, with editing and a CSV export.

The greeting name and clock format stay in the browser. The `income_entries` table remains from a removed income ledger and is unused.

## Protected deployment

The live site runs on Cloudflare Workers. The Worker authenticates every asset request, including direct requests for the Airbnb report. A successful sign-in sets a cookie that expires after 30 days.

Deploy from a local machine with access to the private report, the dashboard PDF, the digital title-register page, and the Saxon Drive folder. Keep `Mavrommatis.compreg.pdf`, `title-register.html`, and `saxon-drive` next to the report so the prepare script can stage them. The register page and the Saxon Drive files stay out of Git.

```sh
npm test
node scripts/prepare-assets.mjs "/path/to/Airbnb UK income.html" "/path/to/apartment-3d"
npx wrangler deploy
```

Commit, push to `main`, and stage the assets before deploying. Wrangler first runs `scripts/check-deploy.mjs`, which stops the deployment if the folder has uncommitted or untracked files, its commit is not the latest `main` on GitHub, or the staged files differ from the committed ones.

On the first deployment, pass `--secrets-file` with a private JSON file outside the repository containing `SITE_PASSWORD` and an independent, randomly generated `SESSION_SECRET`. Subsequent deployments preserve the configured secrets. Wrangler uploads only the staged assets. The staging directory is git-ignored and the private report is never committed.

## CV library

The CV library has one entry per role. Each CV is an exact, editable copy of its original PDF: real text in the original fonts, sizes, columns and links. The language selector shows every CV in its original language, or all of them in English or Greek.

The private `cvs` folder next to the Airbnb report holds:

- `<id>.pdf`: the original, never changed.
- `layouts/<id>-en.html` and `layouts/<id>-el.html`: the CV pages, with sizes in points. **Edit the text here.** `{{icon:name}}` places `layouts/images/name.png`.
- `<id>-en.pdf` and `<id>-el.pdf`: the downloads, printed from the layouts.

After changing a layout, print its downloads again, then stage and deploy the site. Leave out the CV ID to print them all.

```sh
node scripts/export-cv-pdfs.mjs "/path/to/private/cvs" finance-2026
```

Printing needs Google Chrome. The PDFs use Calibri and Bell MT from Microsoft Office when it is installed. The website uses Carlito, a free font with the same letter widths (`fonts/OFL.txt`). To add a CV, add its card to `cv.html` with its original language in `data-cv-lang`, its title to `cv.js`, and both layouts. CV text and PDFs stay behind sign-in and out of Git.

## Editing Airbnb amounts

The monthly report saves Income and Expenses edits to the protected `AIRBNB_DB` database. An edit takes precedence over the imported amount for that one cell. Saving a blank value removes the edit and restores the imported value. Enter a GBP amount or an addition or subtraction formula starting with `=`. The report saves the calculated amount and uses it to update profit. **Export CSV** downloads the selected year, including edits. The prepare script also stages the imported amounts as `airbnb-data.json`, which the Overview reads behind sign-in.

Apply pending database migrations before deploying Worker changes.

```sh
npx wrangler d1 migrations apply controlcenter-airbnb --remote
```

## Tavros Apartment Remodel

The Remodel page links to four 3D walkthroughs: the apartment as it is now, the latest planned remodel, an alternative of that remodel with the bed and sofa on the other side of the room, and a version that uses the TV as the computer screen. The prepare script stages the `current`, `fitted`, `flipped` and `tvdesk` exports from the apartment design folder alongside the report. When a newer design replaces `fitted`, change its `source` in the script. Both use the same viewer, kept in the `walkthrough` folder beside the designs, with the controls of the Saxon Drive walkthrough: photos, 3D, floor plan, gallery and room map. After changing a model, run `node walkthrough/build.mjs current --bake`, `remodel --bake`, `flipped --bake` or `tvdesk --bake` there to rebuild it. The optional design folder argument defaults to `~/Documents/apartment-3d`. The assets stay behind site sign-in and out of Git. Each remodel also has a materials list, `materials.html`, made from its own model by `node walkthrough/materials.mjs remodel flipped tvdesk`. It lists quantities, suppliers that deliver to Tavros and approximate prices; the prepare script stages it beside the walkthrough.

## Saxon Drive

The Saxon page links to the house walkthrough, which is now [its own site](https://72-saxon-drive-particulars.mavrommatis.workers.dev/) with its own [repository](https://github.com/cynicalthought/72-Saxon-Drive-Particulars). The prepare script stages `saxon.html`, its stills, and the photograph gallery from the private `saxon-drive` folder beside the Airbnb report. Those files stay behind site sign-in and out of Git. The gallery loads thumbnails until a photograph is opened.

## Title register

The Title page is a digital reading of the scanned HM Land Registry completion letter and official copy of the register. The prepare script stages the private `title-register.html` as `title.html`. The original scan remains available to download. Both stay behind site sign-in.

## AI subscription reset timers

The Overview dashboard reads live usage for **Claude**, **Codex**, **Antigravity**, and **Cursor**. Each card uses that product’s official logo. A local script refreshes Claude, Codex, and Antigravity from the signed-in tools on this Mac, and reads Cursor from the T3 cache when no local Cursor usage command is installed. It then stores only percentages and reset times in the protected D1 table `ai_usage`. Provider logins stay on the Mac. The hosted Worker cannot read the Mac filesystem, so the dashboard shows the last synced snapshot. If a local refresh fails, that subscription keeps its previous snapshot.

Keep the site password in a private file outside the repository, then sync:

```sh
node scripts/sync-ai-usage.mjs
```

The private file is `~/Control Center Private/ai-usage-sync.env` and contains `SITE_URL` and `SITE_PASSWORD`. A LaunchAgent reruns the same script about once a minute. Manual timer controls remain only as a fallback when no live snapshot is stored. Apply the `0003_ai_usage` migration before deploying this change.

## Purchases sync

A scheduled T3 Code task checks Skroutz.gr, eBay.co.uk, Amazon.co.uk and Amazon.de in the app's signed-in browser. `node scripts/sync-purchases.mjs plan` prints the page and read-only expression for each store. The results go in a JSON file, and `node scripts/sync-purchases.mjs apply <file>` adds new orders and updates open ones. It matches on order number, keeps saved names, costs and notes, and leaves finished orders alone. The Purchases page shows when the stores were last checked and names any that could not be read. Kotsovolos is not covered because its sign-in expires quickly.

Order details never go in Git. The script signs in with the same private file as the AI usage sync.
