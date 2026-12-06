# gym.ai — Gym Buddy AI

A personal AI gym buddy: purpose-first onboarding, a weekly workout plan
(bodybuilding, calisthenics, Olympic lifting, general training), meal and
water guidance, weight/activity tracking, daily progress-photo check-ins
with a coach note, and a coach chat.

## Free stack

| Piece | Choice |
| --- | --- |
| Hosting | Cloudflare Pages (free) — config in `wrangler.toml` |
| Auth + Database + Photo storage | Supabase (free) — project ref `wcybshmzyubnnfnxqblq`, Mumbai |
| Repo + deployment source | GitHub — repo created: https://github.com/arkvectushero/gym-buddy-ai (README only; a code push was attempted on 2026-12-06 and blocked — GitHub returned 403 because the Muse GitHub App has no write access to this repo). Once pushed + connected, every push to `main` auto-deploys on Pages |
| AI coach | Built-in inference today; a server-side free-tier router can be swapped in later (keys only as server environment variables) |

## Status (honest)

- The app runs today inside its Muse page. **There is no public link yet**
  — the GitHub repo exists (https://github.com/arkvectushero/gym-buddy-ai,
  README only). A code push was attempted on 2026-12-06 via the GitHub
  connector and was **blocked**: GitHub refused it with "403 Resource not
  accessible by integration" (the Muse GitHub App installation lacks
  write/Contents permission on this repo), so no code reached GitHub.
  Fix: grant the Muse GitHub App write access to this repo in GitHub
  Settings → Applications, or push manually with git (see DEPLOYMENT.md).
  Note: the connector's snapshot push accepts text files only, so the two
  binary images (`client/src/assets/hero.webp`, `icon.jpg`) cannot travel
  through it and must be added by a normal git push. The Cloudflare Pages
  deployment has not happened. No public link must be claimed until the
  code is pushed and a Pages deployment is verified live.
- Supabase: project created, **email auth ON**, **Google auth OFF** (needs
  Google Cloud OAuth credentials), private **`progress-photos` bucket
  created with its 4 access policies**, and **all 7 app tables created**
  with Row Level Security on (`supabase/schema.sql` has been run — verified
  2026-12-06: anonymous REST reads are refused with 401). The app's
  day-to-day data still lives in the Muse page's own storage until the
  app-side migration to Supabase is done.

## Deploy to Cloudflare Pages (from GitHub)

1. Push the website code to the existing GitHub repo
   (https://github.com/arkvectushero/gym-buddy-ai, `main` branch) — exact
   commands are in `DEPLOYMENT.md`. Verify `client/`, `server/`, and
   `wrangler.toml` show on GitHub before continuing.
2. Cloudflare dashboard → Workers & Pages → Create application → Pages
   → Connect to Git → select `arkvectushero/gym-buddy-ai`.
3. Build settings:
   - Project name: `gym-ai`
   - Production branch: `main`
   - Framework preset: None
   - Build command: `bun run build`
   - Build output directory: `client/dist`
   - Root directory: `/`
4. Deploy, then open the generated `*.pages.dev` address and verify the
   site loads before sharing any link.
5. Supabase → Authentication → URL Configuration → add the Pages address
   (and later the custom domain) to Redirect URLs.
6. Optional: Pages → Custom domains → attach a domain when bought.

Exact commands, limits, and the full checklist live in `DEPLOYMENT.md`.

## Supabase setup (one-time, project owner only)

1. ✅ Done: `supabase/schema.sql` has been run in the project's SQL
   Editor. It created all app tables, turned on Row Level Security with
   own-rows-only policies, and added the storage policies for the private
   `progress-photos` bucket. It is safe to re-run if ever needed.
2. Google login (optional, later): create a Google Cloud OAuth client,
   then Supabase → Authentication → Providers → Google → paste the client
   ID + secret and switch it on.

## Security rules

- Only the Supabase **publishable** key is in frontend code
  (`client/src/supabase.ts`). The secret/service-role key, the database
  password, and all AI keys must never be committed — they belong in
  server-side environment variables only.
- Row Level Security stays ON for every table; photos live in a private
  bucket under `{user_id}/…` paths.
- No passwords are ever collected by app code or chat — Supabase Auth
  handles them.
