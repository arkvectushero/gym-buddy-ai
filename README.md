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
| Repo + deployment source | GitHub — repo: https://github.com/arkvectushero/gym-buddy-ai; website code pushed on 2026-12-06 (commit `a9b7dba7d8f2dd26321892aad0a2572b6ace3528`) with the standalone-build fix pushed on top on 2026-12-07 (commit `676d39cfcfc5efe571827dfd1c201c568ce65254`). Once connected to Cloudflare Pages, every push to `main` auto-deploys |
| AI coach | Built-in inference in the Muse-hosted app; instant rule-based answers on the public static site; a server-side free-tier router can be swapped in later (keys only as server environment variables) |

## Status (honest)

- The app runs today inside its Muse page. **There is no public link yet.**
  The website code is on GitHub
  (https://github.com/arkvectushero/gym-buddy-ai): the first push
  (2026-12-06, commit `a9b7dba7d8f2dd26321892aad0a2572b6ace3528`, 26 text
  source files, verified by reading the repo back) was followed on
  2026-12-07 by the **standalone-build fix** (commit
  `676d39cfcfc5efe571827dfd1c201c568ce65254`), also verified by read-back.
  The fix removed every Cloudflare blocker: `package.json` no longer
  depends on a Muse-only local file path (npm dependencies only,
  lockfile regenerated), `bun run build` builds **only** the static
  client into `client/dist` (a standalone `Bun.build` that needs no
  Muse SDK — SDK imports are aliased to on-device shims in
  `client/src/standalone/`, so public-site data lives in the visitor's
  browser and the coach uses its instant rule-based answers there),
  and no binary image is needed (the onboarding hero is inline SVG;
  `icon.jpg` is only the Muse app icon, not part of the website
  build). The fix was verified outside Muse: clean `bun install` +
  `bun run build` from just the repo files, plus an end-to-end run of
  the on-device data layer. The Cloudflare Pages deployment itself has
  not happened. No public link must be claimed until a Pages
  deployment is verified live.
- Supabase: project created, **email auth ON**, **Google auth OFF** (needs
  Google Cloud OAuth credentials), private **`progress-photos` bucket
  created with its 4 access policies**, and **all 7 app tables created**
  with Row Level Security on (`supabase/schema.sql` has been run — verified
  2026-12-06: anonymous REST reads are refused with 401). The app's
  day-to-day data still lives in the Muse page's own storage (and, on
  the public static site, in the visitor's browser) until the app-side
  migration to Supabase is done.

## Deploy to Cloudflare Pages (from GitHub)

1. Website code: **pushed ✓** to the GitHub repo
   (https://github.com/arkvectushero/gym-buddy-ai, `main` branch) —
   first push commit `a9b7dba`, standalone-build fix on top; the build
   from this repo was verified outside Muse (see Status above).
2. Cloudflare dashboard → Workers & Pages → Create application →
   **From Git repository** → select `arkvectushero/gym-buddy-ai`.
   (If a setup screen shows a Deploy command like `npx wrangler
   deploy`, that's the Worker flow — go Back and choose the
   Git-repository / Pages flow.)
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
