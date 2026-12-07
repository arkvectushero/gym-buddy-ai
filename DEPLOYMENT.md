# gym.ai — Deployment checklist (free stack)

Status today (2026-12-07): **GitHub repo created, code PUSHED,
standalone build FIXED and verified, NOT deployed.** The website code
is on GitHub at https://github.com/arkvectushero/gym-buddy-ai (`main`):
first push commit `a9b7dba7d8f2dd26321892aad0a2572b6ace3528` (26 text
source files, 2026-12-06, verified by read-back) plus the
standalone-build fix pushed on top (commit
`676d39cfcfc5efe571827dfd1c201c568ce65254`, 2026-12-07, verified by
read-back). gym.ai currently runs
inside its Muse page and is live on Netlify. The chosen host is now
**Firebase Hosting** (free, no badge — see the Firebase section
below); do not claim a Firebase link until a deployment is created
and its `*.web.app` address is verified live. This file, `wrangler.toml`, `README.md`, and
`.gitignore` are the deployment package that ships to GitHub with the
code.

## The standalone build (fixed 2026-12-07)

The first push could not have built on Cloudflare: `package.json`
depended on the Muse SDK through a local file path
(`file:/opt/hatch/…`), the build script also built the server, the
client bundler imported the SDK, and the onboarding screen imported a
binary hero image that is not on GitHub. All four blockers are fixed:

- `package.json` now carries **only npm dependencies** — no
  `file:/opt/hatch` path anywhere, and `bun.lock` was regenerated to
  match. A clean `bun install` from just the repo files succeeds.
- `bun run build` now builds **only the client**: `client/build.mjs`
  delegates to `client/build-standalone.mjs` outside Muse (plain
  `Bun.build` + the Tailwind plugin from npm), outputting the static
  site to `client/dist`. The Muse build path is unchanged — inside
  Muse the same `build.mjs` delegates to the SDK build instead
  (`bun run build:space` runs the full Muse server + client build).
- Every Muse SDK import in the client is aliased by the standalone
  build to on-device shims in `client/standalone/`: the action
  client becomes a localStorage-backed implementation with the same
  action names, response shapes, plan/meal templates, and coaching
  maths as the server. On the public static site, data stays in the
  visitor's own browser, and the coach answers with the server's
  instant rule-based answers (the full AI coach runs in Muse; photo
  notes say plainly that AI notes aren't connected on the static
  site). Nothing about this is hidden in the app's Website tab.
- **No binary assets are needed**: the onboarding hero is an inline
  SVG component in `App.tsx` (the old `hero.webp` import is gone), and
  `icon.jpg` is only the Muse app icon — it is not part of the
  website build and does not need to be on GitHub.

Verified outside Muse (2026-12-07): copied exactly the repo files to
a clean folder with no `node_modules`, ran `bun install` (succeeded —
68 packages, all from npm), ran `bun run build` (succeeded —
`client/dist/index.html` + hashed JS/CSS assets, no `/opt/hatch`
strings in the output), and exercised the on-device data layer
end-to-end (profile maths, dashboard, water/workout logs, streak,
coach quick + fallback answers, progress counts all correct).

**Layout fix (2026-12-07, later):** the first public deployment
(Netlify) rendered the landing page almost unstyled — buttons and
labels ran together and the long Supabase setup text sat in the middle
of the page. Root cause: the standalone build's Tailwind plugin
(`bun-plugin-tailwind`) only collects class candidates from modules
Bun loads, so it silently emitted a ~12 KB stylesheet missing nearly
every utility (`.gap-*`, `.px-*`, `.w-full`, …); the earlier
verification checked build success and the data layer, not the CSS
contents. Fix: `client/src/theme.css` now names its content sources
explicitly (`@source ".";` and `@source "../standalone";`), which both
the Muse build and the standalone build honor. The same change also
tidied the landing layout: the full Supabase status/setup panel moved
to the Website tab (the landing keeps a one-line connection summary),
the email/password fields stack full-width with labels above them, the
setup option buttons are full-width grid cells with real gaps, and the
setup form gained bottom padding so a host's floating badge never
covers content. Re-verified in a clean room: fresh `bun install` +
`bun run build` now emits a ~24 KB stylesheet containing the utilities
the page uses. **The live Netlify site is not fixed until Netlify
redeploys from the push carrying this fix and the page is re-checked
in a browser.**

**Landing cleanup + badge clearance (2026-12-07, follow-up):** two
things were still wrong on the live landing after the layout fix.
(1) The one-line Supabase summary pill and the multi-line Google
heads-up paragraph were still on the landing — both are now removed
from the landing entirely (`SupabaseLandingLine` is deleted; the
sign-in card is just the Google button, email, password, Sign in with
email, and Create account). The full Supabase status panel and the
Google setup steps live only in the Website tab, as before.
(2) Netlify's fixed "Powered by Netlify" badge still floated over the
right edge of full-width controls while scrolling. The standalone
build now ships `client/standalone/host-badge-clearance.css` (imported
only by the standalone entry): a fixed guard strip masks the
viewport's bottom band with the page background so content is never
visible under the badge mid-scroll (it hides itself when the app's
own bottom nav is present), the app root gains deep bottom padding
plus `scroll-padding-bottom`, phone-width page columns gain a wider
right gutter, and the setup form's bottom padding grew to `pb-44`.
**The live Netlify site is not fixed until Netlify redeploys from the
push carrying this change and the page is re-checked in a browser.**

**Public privacy page (2026-12-07, follow-up):** Google will not let
the gym.ai OAuth app be published for all accounts until it has a
public privacy-policy URL on the site domain. The standalone build
now ships a full, self-contained privacy policy page
(`client/standalone/privacy/index.html`, copied verbatim into
`client/dist/privacy/` by `client/build-standalone.mjs`), served as a
real page at **https://gym-buddy-ai-vi5u.netlify.app/privacy/** once
Netlify redeploys. It covers what data is collected (account email/name
from Google sign-in, profile details, workouts, weight/water logs,
progress photos), how it is used (to run the coaching app), where it
is stored (Supabase), that photos are private to the user, that data
is not sold, and the contact email arkvectus@gmail.com. The app links
to it from the landing setup form's privacy disclosure and from the
Website tab's privacy section; the existing short in-page privacy
text stays. Clean-room verified: fresh `bun install` + `bun run build`
→ `client/dist/privacy/index.html` present with the full policy text.
**The live link is not claimed working until Netlify redeploys from
the push carrying this change and the URL is re-checked in a
browser.**

**Firebase Hosting config added (2026-12-07, follow-up):** the user
chose Firebase Hosting (free Spark plan, no "Powered by" badge) over
Netlify. The repo now carries the full Hosting setup:

- `firebase.json` — Hosting serves `client/dist`; ignore rules cover
  `firebase.json`, hidden files (`**/.*`), and `**/node_modules/**`;
  a catch-all rewrite (`**` → `/index.html`) serves the SPA for any
  route that is not a real file. Real files still win: `/privacy/` is
  a physical page in `client/dist/privacy/index.html`, so the privacy
  policy loads directly at that path, and the rewrite only catches
  app routes with no file behind them.
- `.firebaserc` — the project id is a clearly marked placeholder
  (`REPLACE_WITH_YOUR_FIREBASE_PROJECT_ID`). No real Firebase project
  exists yet; **do not invent one** — the owner creates the free
  project and replaces the placeholder.
- `.github/workflows/firebase-hosting-merge.yml` — on every push to
  `main`: checkout, set up Bun, `bun install`, `bun run build`, then
  deploy to the live channel via
  `FirebaseExtended/action-hosting-deploy` using the
  `FIREBASE_SERVICE_ACCOUNT` GitHub secret (the service-account JSON
  key lives only in GitHub Secrets, never in the repo).

**Not done, and not claimed:** no Firebase project has been created,
the `.firebaserc` placeholder has not been replaced, the
`FIREBASE_SERVICE_ACCOUNT` secret has not been added, and no Firebase
deployment has run — so there is no `*.web.app` / `*.firebaseapp.com`
link yet. The workflow will fail at the deploy step until the owner
completes those two one-time setup steps (create project + add
secret). Netlify remains the current live host until Firebase is
actually deployed and its URL is verified.

## Chosen stack (all free tiers)

| Piece | Choice | Why / free-plan notes |
| --- | --- | --- |
| Hosting | **Firebase Hosting** (chosen) | Free Spark plan: 10 GB storage, 360 MB/day transfer, **no "Powered by" badge**. Config: `firebase.json` (serves `client/dist`) + `.firebaserc` (placeholder project id) + GitHub Action that deploys on every push to `main`. Project not created yet — Netlify is the live host until the move completes. |
| Hosting (alternative) | Cloudflare Pages | Unlimited static bandwidth, 500 builds/month on the free plan. Config (`wrangler.toml`) still in the repo; sign-in was blocked earlier, so it is not the active plan. |
| Hosting (current, leaving) | Netlify | The site is live here today, but the floating "Powered by Netlify" badge cannot be hidden on the free plan (paid plan required) — the reason for the Firebase move. |
| Not used | Vercel Hobby | Hobby plan is non-commercial only — does not fit a website meant to earn. |
| Auth + DB + Storage | Supabase free | Email login on, Google after OAuth setup, Postgres, private photo Storage, Row Level Security. Free: 50,000 monthly active users, 500 MB database, 1 GB storage; projects pause after ~1 week idle and wake on visit. |
| AI | Muse built-in inference today (in the Muse-hosted app); rule-based coach on the static site; free-tier router later | Production keys go in server-side environment variables only. Free tiers rate-limit — never promise "unlimited". |
| Domain | Cloudflare Registrar (or any registrar) | Not bought yet. A free `*.pages.dev` address works until a custom domain is attached. |

## Cloudflare Pages settings (use exactly these)

The code is already pushed, so the project can be created now:

1. Cloudflare dashboard → Workers & Pages → Create application →
   **From Git repository** → sign in to GitHub if asked → select the
   repo `arkvectushero/gym-buddy-ai`.
   (In the current dashboard, "Create application" opens a menu —
   choose **From Git repository**, not a Worker template. If a "Set up
   your application" screen shows a Deploy command like
   `npx wrangler deploy`, you are in the Worker flow — go Back and
   pick the Git-repository / Pages flow instead.)
2. Set up builds and deployments — use exactly:
   - Project name: `gym-ai`
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: `bun run build`
   - Build output directory: `client/dist`
   - Root directory: `/` (leave blank / default)
3. Environment variables: none required for the static frontend today.
   The Supabase publishable key is already in `client/src/supabase.ts`
   (frontend-safe). Future AI/router keys go here as server-side
   variables only — never in code, never in the repo.
4. Save and Deploy. Wait for the first build to finish, then open the
   generated address — it will look like `https://gym-ai.pages.dev` —
   and verify the site actually loads. Only a verified load makes the
   public link real; share that exact address, nothing guessed.
5. After it loads: Supabase → Authentication → URL Configuration → add
   `https://gym-ai.pages.dev` (the exact address Cloudflare shows) to
   Redirect URLs, or Google sign-in will bounce after deployment.

Code updates after this: edit the code, then sync it to GitHub the
same way it was pushed (the Muse GitHub connector's snapshot push,
which carries text files — the codebase is kept text-only for exactly
this reason). Every push to `main` then auto-deploys on Cloudflare.
If you ever push by hand from a computer instead, clone
https://github.com/arkvectushero/gym-buddy-ai.git, copy the code in
(everything except `node_modules/`, `.git/`, `client/dist/`, `audits/`,
and `app.db` — `.gitignore` already excludes those), then
`git add . && git commit -m "…" && git push`.

`.gitignore` already excludes `node_modules/`, build output, the local
`app.db`, audit captures, and `.env*` files.

## Supabase status (updated 2026-12-06, after the schema run)

- **Project created ✓** — ref `wcybshmzyubnnfnxqblq`, Mumbai (ap-south-1),
  Free Plan. Project URL + publishable key are in `client/src/supabase.ts`
  and the connection was re-tested live: Auth healthy, **Email provider ON**.
- **Schema run ✓** — `supabase/schema.sql` has been run successfully. All
  7 tables exist (`profiles`, `weight_logs`, `water_logs`, `workout_logs`,
  `activity_logs`, `chat_messages`, `progress_photos`) with Row Level
  Security on; verified live — an anonymous REST request to any table now
  gets 401 "permission denied" instead of the pre-schema 404.
- **Storage bucket ready ✓** — private `progress-photos` bucket exists
  with its 4 access policies (added by the schema run).
- **Not done yet**: the **Google provider is OFF** (needs a Google Cloud
  OAuth client ID + secret). Redirect URLs have not been added. The app's
  day-to-day data has not been migrated to Supabase yet — in Muse it
  lives in the Muse page's own database/blobs; on the public static
  site it lives in the visitor's browser. (The in-app Website tab that
  used to show this status was removed on 2026-12-07 — see the dated
  note at the end of this file. Sign-in now lives in the Profile tab.)

## Steps, in order

1. ✅ Done — GitHub repo created: https://github.com/arkvectushero/gym-buddy-ai
   (public). ✅ Code pushed 2026-12-06 — commit
   `a9b7dba7d8f2dd26321892aad0a2572b6ace3528` on `main` (26 text source
   files, verified by read-back) after the owner granted the Muse
   GitHub App read/write access. ✅ Standalone-build fix pushed
   2026-12-07 — commit `676d39cfcfc5efe571827dfd1c201c568ce65254`
   (verified by read-back): the Cloudflare blockers above
   are fixed and the build was proven outside Muse, so a Pages build
   from `main` is now expected to pass with the settings below.
2. ⏳ Pending — Firebase Hosting: create the free project (Spark
   plan), replace the `.firebaserc` placeholder with the real project
   id, and add the `FIREBASE_SERVICE_ACCOUNT` GitHub secret. The
   workflow in `.github/workflows/firebase-hosting-merge.yml` then
   deploys on every push to `main`. Verify the generated `*.web.app`
   address loads — only then does a Firebase public link exist.
   (Cloudflare Pages settings above remain as a documented
   alternative.)
3. ✅ Done — Supabase SQL Editor: `supabase/schema.sql` has been run
   (7 tables, Row Level Security, 4 storage policies on the private
   bucket).
4. Supabase → Authentication → Providers: Email is **already on**; enable
   Google later with a free Google Cloud OAuth client ID + secret.
5. Supabase → Authentication → URL Configuration: add the Firebase
   Hosting address (and later the custom domain) to Redirect URLs, or
   Google sign-in will bounce.
6. Add production AI/router keys as server-side environment variables
   only, never committed to GitHub.
7. Firebase Hosting → Add custom domain: attach the domain when bought.
8. Only after the public address exists: wire push/email notifications.
   In-app daily alerts already work inside the app today.
9. Backups: export a copy from Supabase (Database → Backups) on a routine.
   The free plan's built-in backup window is short — don't call backups
   "done" until an export routine exists.

## Security rules that travel with the code

- Row Level Security stays ON for every table; policies scope every row to
  `auth.uid() = user_id`.
- Progress photos live in a private bucket under `{user_id}/…` paths.
- No passwords are ever collected by app code or chat — Supabase Auth
  handles them.
- No secret (service-role key, AI keys) is ever committed to this repo.

## Note (2026-12-07): Website tab removed, Profile tab added

The user asked to remove the Website section and keep the personal
things in a Profile section instead. The app's bottom navigation is now
Today / Plan / Coach / Meals / Progress / **Profile** — there is no
Website tab and no Website/admin status panel anywhere in the app (the
`getSiteStatus` server action and its standalone on-device twin were
removed with it; the dated notes above that mention the Website tab
describe the app as it was when they were written). The Profile tab
holds: the Supabase sign-in card (signed-in state with name + email and
Sign out, or the Google / email login form when signed out), the full
profile details (name, gender, age, height, weight, target weight, body
fat %, BMI, daily activity, experience level, goal, training track,
protein/water targets) with an Edit profile button, today's weight log,
today's water log, and the link to the full privacy policy (the public
`/privacy/` page is unchanged). Supabase/Google sign-in wiring is
untouched. Verified: Muse build + typecheck pass; clean-room standalone
build (`bun install` + `bun run build` → `client/dist`) passes with the
Profile tab in the bundle, no Website/admin strings, and the privacy
page emitted. **The live Netlify and Firebase links are NOT updated by
this note** — they update when each host redeploys from the GitHub push
carrying this change, and they need a browser re-check before anyone
claims the live sites show the Profile tab.
