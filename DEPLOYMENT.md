# gym.ai — Deployment checklist (free stack)

Status today (2026-12-06): **GitHub repo created, code NOT pushed,
NOT deployed.** A push of the website code (26 text source files) was
attempted on 2026-12-06 through the Muse GitHub connector and was
**blocked by GitHub**: `failed to create tree: POST
https://api.github.com/repos/arkvectushero/gym-buddy-ai/git/trees: 403
Resource not accessible by integration` — the Muse GitHub App
installation does not have write (Contents) permission on this repo.
No commit was created; the repo still holds only its initial README
commit (`8eef28c2d792f61d1b9db2632f06c7f4db7b14e5`). Fix: in GitHub →
Settings → Applications → Muse GitHub App, grant write access to this
repository, then re-run the push — or push manually with git using the
commands below. The connector's snapshot push also accepts text files
only, so the binary images `client/src/assets/hero.webp` and `icon.jpg`
must go in via a normal git push. The public repo exists at
https://github.com/arkvectushero/gym-buddy-ai — README only so far, no
website code in it yet. gym.ai currently runs inside its Muse page.
There is **no public link** — do not claim one until the code is pushed,
a Cloudflare Pages deployment is created, and its `*.pages.dev` address
is verified live. This file, `wrangler.toml`, `README.md`, and
`.gitignore` are the deployment package that ships to GitHub with the code.

## Chosen stack (all free tiers)

| Piece | Choice | Why / free-plan notes |
| --- | --- | --- |
| Hosting | **Cloudflare Pages** (primary) | Unlimited static bandwidth, 500 builds/month, Pages Functions 100k requests/day on the free plan. Git-connected: every push auto-deploys. Config: `wrangler.toml` (name `gym-ai`, output `client/dist`). |
| Hosting (backup) | Netlify | Current free plan is credit-based — roughly 15 GB bandwidth or ~20 production deploys/month. Fine as a fallback, tighter than Cloudflare. |
| Not used | Vercel Hobby | Hobby plan is non-commercial only — does not fit a website meant to earn. |
| Auth + DB + Storage | Supabase free | Email login on, Google after OAuth setup, Postgres, private photo Storage, Row Level Security. Free: 50,000 monthly active users, 500 MB database, 1 GB storage; projects pause after ~1 week idle and wake on visit. |
| AI | Muse built-in inference today; free-tier router later | Production keys go in server-side environment variables only. Free tiers rate-limit — never promise "unlimited". |
| Domain | Cloudflare Registrar (or any registrar) | Not bought yet. A free `*.pages.dev` address works until a custom domain is attached. |

## Cloudflare Pages settings (use exactly these)

Create the project only AFTER the code push below is verified:

1. Cloudflare dashboard → Workers & Pages → Create application → Pages
   → Connect to Git → sign in to GitHub if asked → select the repo
   `arkvectushero/gym-buddy-ai`.
2. Set up builds and deployments — use exactly:
   - Project name: `gym-ai`
   - Production branch: `main`
   - Framework preset: None
   - Build command: `bun run build`
   - Build output directory: `client/dist`
   - Root directory: `/` (leave blank / default)
3. Environment variables: none required for the static frontend today.
   The Supabase publishable key is already in `client/src/supabase.ts`
   (frontend-safe). Future AI/router keys go here as server-side variables
   only — never in code, never in the repo.
4. Save and Deploy. Wait for the first build to finish, then open the
   generated address — it will look like `https://gym-ai.pages.dev` —
   and verify the site actually loads. Only a verified load makes the
   public link real; share that exact address, nothing guessed.
5. After it loads: Supabase → Authentication → URL Configuration → add
   `https://gym-ai.pages.dev` (the exact address Cloudflare shows) to
   Redirect URLs, or Google sign-in will bounce after deployment.

Code push — exact commands (repo already exists; run from a computer
with git + this code). The repo was created with a README, so clone it
first and copy the website code in — do NOT `git init` over it blindly:

```sh
# 1. Clone the existing repo
git clone https://github.com/arkvectushero/gym-buddy-ai.git
cd gym-buddy-ai

# 2. Copy the gym.ai website code into this folder (everything except
#    node_modules/, .git/, client/dist/, audits/, and app.db — the
#    repo's .gitignore already excludes those, but don't copy them in
#    the first place). Keep the repo's existing README history in mind:
#    the code's README.md replaces it on push, which is expected.

# 3. Commit and push to main
git add .
git status   # check: no .env files, no app.db, no node_modules listed
git commit -m "gym.ai — full website code (deployment-ready)"
git branch -M main
git push -u origin main
```

If instead the code folder already has its own git history, add the
repo as its remote and push (resolve the README conflict by keeping
the code's README.md):

```sh
git remote add origin https://github.com/arkvectushero/gym-buddy-ai.git
git fetch origin
git branch -M main
git add .
git commit -m "gym.ai — full website code (deployment-ready)"
git push -u origin main
```

Verify the push: open https://github.com/arkvectushero/gym-buddy-ai and
confirm `client/`, `server/`, `wrangler.toml`, and `DEPLOYMENT.md` are
visible on the `main` branch. Only then is "code pushed" true.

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
  day-to-day data has not been migrated to Supabase yet — it still lives
  in the Muse page's own database/blobs. The app shows this same
  live-tested status on its setup screen and Website tab.

## Steps, in order

1. ✅ Done — GitHub repo created: https://github.com/arkvectushero/gym-buddy-ai
   (public, README only). ⛔ Push attempted 2026-12-06 — BLOCKED by GitHub
   App permissions (403, see header). ⏳ Pending — grant the Muse GitHub
   App write access (or push manually with git, exact commands above),
   push the website code to `main`, and verify the files on GitHub.
2. ⏳ Pending — Cloudflare Pages → Create project → connect the GitHub
   repo with the settings above. Verify the generated `*.pages.dev`
   address loads — only then does a public link exist.
3. ✅ Done — Supabase SQL Editor: `supabase/schema.sql` has been run
   (7 tables, Row Level Security, 4 storage policies on the private
   bucket).
4. Supabase → Authentication → Providers: Email is **already on**; enable
   Google later with a free Google Cloud OAuth client ID + secret.
5. Supabase → Authentication → URL Configuration: add the Cloudflare
   Pages address (and later the custom domain) to Redirect URLs, or
   Google sign-in will bounce.
6. Add production AI/router keys as environment variables in Cloudflare
   Pages settings — server-side only, never committed to GitHub.
7. Cloudflare Pages → Custom domains: attach the domain when bought.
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
