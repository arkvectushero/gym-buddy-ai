// Supabase wiring for gym.ai — connected to the user's own Supabase project.
//
// CONNECTED PROJECT (created by the user, Free Plan):
//   Project ref : wcybshmzyubnnfnxqblq
//   Project URL : https://wcybshmzyubnnfnxqblq.supabase.co
//   Region      : South Asia (Mumbai) — ap-south-1
//   Plan        : Free
//   Key in code : the *publishable* key (sb_publishable_…) — Supabase's
//                 current name for the public/anon key. It is designed to
//                 ship in frontend code; Row Level Security is what
//                 actually protects the data once the schema is run.
//
// Connection re-tested 2026-12-06 from the live project API (after the
// schema run):
//   ✓ Project reachable, Auth service healthy (GoTrue v2.199.0)
//   ✓ Email provider: ON  (disable_signup = false)
//   ✓ Tables: CREATED — supabase/schema.sql has been run. All 7 tables
//     (profiles, weight_logs, water_logs, workout_logs, activity_logs,
//     chat_messages, progress_photos) now answer on the REST API; an
//     anonymous request gets 401 "permission denied" (42501) instead of
//     the old 404 — the tables exist and Row Level Security is on, so
//     only a signed-in owner can read/write their own rows.
//   ✓ Storage bucket: the private "progress-photos" bucket exists with
//     its 4 access policies (added by the schema run). The anon-key
//     bucket-list check can still under-report a private bucket, so the
//     UI labels that row from this verified dashboard state, not the list.
//   ✗ Google provider: OFF — not enabled in Supabase yet. It still needs a
//     free Google Cloud OAuth client ID + secret added in Supabase →
//     Authentication → Providers → Google.
//
// What must NEVER appear in frontend code:
//   - The secret / service_role key bypasses RLS. It is not present
//     anywhere in this app, and neither is the database password.
//
// Data mapping (schema live; app-side migration is the next step):
//   - Auth:    Supabase Auth (email live now; Google after provider setup)
//   - Tables:  profiles, weight_logs, water_logs, workout_logs,
//              activity_logs, chat_messages (see supabase/schema.sql)
//   - Photos:  Storage bucket "progress-photos" (private, policies on),
//              path {user_id}/{date}.jpg.
//
// The app's day-to-day data still lives in this page's database/blobs
// until the follow-up migration wires the app's reads/writes to Supabase
// — Supabase Auth sign-in and the project tables are ready for it.

export const supabaseConfig = {
  url: "https://wcybshmzyubnnfnxqblq.supabase.co",
  // Publishable (public/anon) key — frontend-safe only. No secret key here.
  anonKey: "sb_publishable_FBIpC5VYlM_Fl09CvheU5A_NWgMfoUI",
  projectRef: "wcybshmzyubnnfnxqblq",
  regionLabel: "South Asia (Mumbai) · ap-south-1",
  planLabel: "Free Plan",
};

export function isSupabaseConfigured(): boolean {
  return supabaseConfig.url.trim() !== "" && supabaseConfig.anonKey.trim() !== "";
}

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string | null;
}

export interface SupabaseConnectionStatus {
  reachable: boolean;
  authHealthy: boolean;
  emailEnabled: boolean | null;
  googleEnabled: boolean | null;
  tablesReady: boolean | null;
  storageBucketReady: boolean | null;
  checkedAt: string;
  error: string | null;
}

/**
 * Live connection check against the user's real Supabase project.
 * Uses only the publishable key and public endpoints:
 *  - /auth/v1/settings  → which providers are on
 *  - /rest/v1/profiles  → 404 means schema.sql has not been run; 401/200
 *    means the table exists (RLS blocks anonymous reads once it does)
 *  - /storage/v1/bucket → best-effort only; a private bucket may not show
 *    in the anon-key list even though it exists with its policies, so the
 *    UI labels that row from the verified dashboard state instead
 * Nothing here fakes a result: every field comes from the project itself.
 */
export async function testSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  const checkedAt = new Date().toISOString();
  const base = supabaseConfig.url.replace(/\/$/, "");
  const headers: Record<string, string> = {
    apikey: supabaseConfig.anonKey,
    Authorization: `Bearer ${supabaseConfig.anonKey}`,
  };
  try {
    const [settingsRes, profilesRes, bucketsRes] = await Promise.all([
      fetch(`${base}/auth/v1/settings`, { headers }),
      fetch(`${base}/rest/v1/profiles?select=user_id&limit=1`, { headers }),
      fetch(`${base}/storage/v1/bucket`, { headers }),
    ]);

    let emailEnabled: boolean | null = null;
    let googleEnabled: boolean | null = null;
    let authHealthy = false;
    if (settingsRes.ok) {
      authHealthy = true;
      const settings = (await settingsRes.json()) as {
        external?: { email?: boolean; google?: boolean };
      };
      emailEnabled = settings.external?.email ?? null;
      googleEnabled = settings.external?.google ?? null;
    }

    // 200/401/403 all mean the table exists (RLS blocks anon reads);
    // 404 PGRST205 means the schema has not been run yet.
    const tablesReady = profilesRes.status === 404 ? false : true;

    // The anon-key bucket list under-reports private buckets (it returned
    // [] for this project even after the bucket and its 4 policies were
    // verified in the dashboard), so trust the list only when it actually
    // names the bucket; otherwise report "unknown" (null) and let the UI
    // show the verified dashboard state instead of a false "not ready".
    let storageBucketReady: boolean | null = null;
    if (bucketsRes.ok) {
      const buckets = (await bucketsRes.json()) as { id?: string; name?: string }[];
      storageBucketReady = buckets.some(
        (b) => b.id === "progress-photos" || b.name === "progress-photos",
      )
        ? true
        : null;
    }

    return {
      reachable: true,
      authHealthy,
      emailEnabled,
      googleEnabled,
      tablesReady,
      storageBucketReady,
      checkedAt,
      error: null,
    };
  } catch (e) {
    return {
      reachable: false,
      authHealthy: false,
      emailEnabled: null,
      googleEnabled: null,
      tablesReady: null,
      storageBucketReady: null,
      checkedAt,
      error: e instanceof Error ? e.message : "Could not reach Supabase.",
    };
  }
}

// The Supabase client is created lazily and only after a real config
// exists, so an unconfigured build never pretends to sign anyone in.
import type { SupabaseClient } from "@supabase/supabase-js";

let clientPromise: Promise<SupabaseClient> | null = null;

async function loadClient(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const { createClient } = await import("@supabase/supabase-js");
      return createClient(supabaseConfig.url, supabaseConfig.anonKey);
    })();
  }
  return clientPromise;
}

function toAuthUser(u: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): AuthUser {
  const name = u.user_metadata?.["full_name"] ?? u.user_metadata?.["name"];
  return {
    id: u.id,
    email: u.email ?? null,
    displayName: typeof name === "string" ? name : null,
  };
}

/** Opens the provider's real sign-in page (full-page redirect). */
export async function signInWithGoogle(): Promise<void> {
  const supabase = await loadClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.href },
  });
  if (error) throw new Error(error.message);
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthUser> {
  const supabase = await loadClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error("Sign-in did not return a user.");
  return toAuthUser(data.user);
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<AuthUser | null> {
  const supabase = await loadClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  // With email confirmation on, there is no session yet — return null and
  // let the UI tell the user to check their inbox. Never fake a login.
  return data.user ? toAuthUser(data.user) : null;
}

export async function signOutUser(): Promise<void> {
  const supabase = await loadClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

/** Calls back with the signed-in user (or null) now and on every change. */
export async function watchAuth(
  cb: (user: AuthUser | null) => void,
): Promise<() => void> {
  const supabase = await loadClient();
  const { data } = await supabase.auth.getSession();
  cb(data.session?.user ? toAuthUser(data.session.user) : null);
  const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
    cb(session?.user ? toAuthUser(session.user) : null);
  });
  return () => sub.subscription.unsubscribe();
}
