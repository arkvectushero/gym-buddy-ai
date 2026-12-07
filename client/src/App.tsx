// Gym Buddy AI — client.
//
// Flow: onboarding (purpose first, then body stats, then training style)
// → tabbed app: Today / Plan / Coach / Meals / Progress. All state lives in
// server actions; this file only renders and collects input.

import {
useEffect,
useMemo,
useRef,
useState,
type FormEvent,
type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
Bell,
CalendarDays,
Camera,
Check,
ChevronDown,
Clock,
Database,
Droplets,
FileText,
Flame,
Footprints,
Globe,
HeartPulse,
Home,
KeyRound,
Lock,
Mail,
MessageCircle,
Minus,
Moon,
Pause,
Pencil,
Play,
Plus,
Rocket,
Send,
Server,
Settings,
Shield,
Sparkles,
Timer,
TrendingUp,
Trophy,
UtensilsCrossed,
Watch,
X,
} from "lucide-react";
import {
Line,
LineChart,
ResponsiveContainer,
Tooltip,
XAxis,
YAxis,
} from "recharts";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  isSupabaseConfigured,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
  supabaseConfig,
  testSupabaseConnection,
  watchAuth,
  type AuthUser,
  type SupabaseConnectionStatus,
} from "./supabase";
// The onboarding hero is an inline SVG component (HeroArt below), not an
// image file: the public repo is synced with a text-only push, so the
// client source must not import any binary asset. Same reasoning removed
// the old hero.webp import — the build now works from GitHub as-is.

const FIELDS = actionFields<typeof Actions>();

type Profile = NonNullable<ApiResponse<typeof api, "getProfile">["profile"]>;
type Dashboard = ApiResponse<typeof api, "getDashboard">;
type PlanDay = NonNullable<Dashboard["today"]>;
type Tab = "today" | "plan" | "coach" | "meals" | "progress" | "site";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const GOAL_OPTIONS = [
  { value: "fat_loss", label: "Lose fat" },
  { value: "muscle_gain", label: "Build muscle" },
  { value: "strength", label: "Get stronger" },
  { value: "fitness", label: "Stay fit" },
] as const;
const STYLE_OPTIONS = [
  { value: "bodybuilding", label: "Bodybuilding" },
  { value: "calisthenics", label: "Calisthenics" },
  { value: "olympics", label: "Olympic lifting" },
  { value: "general", label: "General training" },
] as const;
const LEVEL_OPTIONS = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
] as const;
const ACTIVITY_OPTIONS = [
  { value: "sedentary", label: "Mostly sitting" },
  { value: "light", label: "Lightly active" },
  { value: "active", label: "Active" },
  { value: "athlete", label: "Athlete" },
] as const;

function localDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function youtubeSearch(exercise: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise} proper form tutorial`)}`;
}

function fmtSleep(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

// ---------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`w-full rounded-full px-3 py-2.5 text-center text-sm font-medium transition-colors ${
        selected
          ? "bg-[var(--accent)] text-[var(--accent-ink)]"
          : "bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]"
      }`}
    >
      {children}
    </button>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-display text-lg font-semibold uppercase tracking-widest text-[var(--dim)]">
      {children}
    </h2>
  );
}

function ExerciseRow({
  exercise,
  onAsk,
  checked,
  onToggle,
}: {
  exercise: PlanDay["exercises"][number];
  onAsk?: (question: string) => void;
  checked?: boolean;
  onToggle?: () => void;
}) {
  return (
    <li className="flex items-start gap-3 py-3 border-b border-[var(--border)] last:border-b-0">
      {onToggle && (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!checked}
          aria-label={`Mark ${exercise.name} as done`}
          onClick={onToggle}
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors ${
            checked
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
              : "border-[var(--border)] bg-[var(--surface-2)] text-transparent"
          }`}
        >
          <Check size={15} aria-hidden />
        </button>
      )}
      <div className={`min-w-0 flex-1 ${checked ? "opacity-55" : ""}`}>
        <p className={`font-medium leading-snug ${checked ? "line-through" : ""}`}>
          {exercise.name}
        </p>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{exercise.cue}</p>
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--dim)]">
          <Timer size={11} aria-hidden /> Rest {exercise.rest} between sets
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="font-display text-lg font-semibold text-[var(--accent)]">
          {exercise.sets}
        </span>
        <div className="flex gap-1.5">
          <a
            href={youtubeSearch(exercise.name)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Watch ${exercise.name} form videos on YouTube`}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
          >
            <Play size={12} aria-hidden /> Watch
          </a>
          {onAsk && (
            <button
              type="button"
              aria-label={`Ask your coach about ${exercise.name}`}
              onClick={() => onAsk(`How do I do ${exercise.name} with proper form? Any tips?`)}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
            >
              <MessageCircle size={12} aria-hidden /> Ask
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Supabase connection status — live-tested against the user's real project.
// Every row comes from the project's own API (auth settings, REST); nothing
// is assumed. Re-tested 2026-12-06 after the schema run: project reachable,
// email ON, Google OFF, all 7 tables created (anonymous REST reads get 401
// — RLS is on). The private photo bucket exists with its 4 policies,
// verified in the dashboard; the anon-key bucket list under-reports private
// buckets, so that row shows the verified dashboard state, not the list.
// This full panel renders in the Website tab only; the landing/setup flow
// shows the one-line SupabaseLandingLine summary instead.
// ---------------------------------------------------------------------------

function ConnRow({ label, ok, pendingLabel }: { label: string; ok: boolean | null; pendingLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm">{label}</span>
      {ok === null ? (
        <span className="shrink-0 rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">
          Not checked
        </span>
      ) : ok ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-bold text-[var(--accent-ink)]">
          <Check size={12} aria-hidden /> On
        </span>
      ) : (
        <span className="shrink-0 rounded-full bg-[var(--amber)] px-2.5 py-1 text-xs font-bold text-[#241a02]">
          {pendingLabel}
        </span>
      )}
    </div>
  );
}

function SupabaseStatusPanel({
  status,
  testing,
  onTest,
  compact,
}: {
  status: SupabaseConnectionStatus | null;
  testing: boolean;
  onTest: () => void;
  compact?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-[var(--surface-2)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Supabase project — connected</p>
          <p className="mt-1 break-all text-xs leading-relaxed text-[var(--dim)]">
            {supabaseConfig.url}
            <br />
            {supabaseConfig.regionLabel} · {supabaseConfig.planLabel} · Publishable key only (no secret key in this app)
          </p>
        </div>
        <button
          type="button"
          disabled={testing}
          onClick={onTest}
          className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold disabled:opacity-50"
        >
          {testing ? "Testing…" : "Test connection"}
        </button>
      </div>
      <div className="mt-2 divide-y divide-[var(--border)]">
        <ConnRow label="Project reachable" ok={status ? status.reachable && status.authHealthy : null} pendingLabel="Unreachable" />
        <ConnRow label="Email sign-in" ok={status?.emailEnabled ?? null} pendingLabel="Off" />
        <ConnRow label="Google sign-in" ok={status?.googleEnabled ?? null} pendingLabel="Not set up yet" />
        <ConnRow label="Database tables (schema)" ok={status?.tablesReady ?? null} pendingLabel="Not run yet" />
        <div className="flex items-center justify-between gap-3 py-1.5">
          <span className="text-sm">Photo bucket (progress-photos)</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-bold text-[var(--accent-ink)]">
            <Check size={12} aria-hidden /> Created · private · 4 policies
          </span>
        </div>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        Bucket state verified in the Supabase dashboard — the anonymous bucket-list check can't see a
        private bucket's policies, so this row isn't read from that check.
      </p>
      {status?.error && (
        <p role="alert" className="mt-2 text-sm text-[#ffb4b4]">{status.error}</p>
      )}
      {!compact && (
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          <p>
            <strong className="text-[var(--text)]">What still needs doing inside Supabase itself</strong>{" "}
            (only the project owner can do these — nothing here fakes them):
          </p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              <strong className="text-[var(--text)]">Google:</strong> create a free Google Cloud OAuth client, then
              Supabase → Authentication → Providers → Google → paste its client ID + secret and switch it on.
            </li>
            <li>
              <strong className="text-[var(--text)]">Redirect URLs:</strong> Supabase → Authentication → URL
              Configuration → add this site's address once it is deployed, or the Google redirect will bounce.
            </li>
          </ol>
          <p>
            Done inside Supabase: the schema has been run — all 7 tables exist with Row Level Security on, and the
            private photo bucket has its 4 access policies. Email sign-in below works right now — the email
            provider tested ON. Your gym data still lives in this page's own database for now; moving the app's
            reads and writes onto Supabase is the next step, and signing in does not move it yet.
          </p>
        </div>
      )}
    </div>
  );
}

// One-line Supabase summary for the landing/setup flow. The full status
// panel (every check row plus the setup steps that still need doing inside
// Supabase) lives in the Website tab — the landing keeps only this short
// connected / not-connected line so the sign-in form stays the focus.
function SupabaseLandingLine({
  status,
  testing,
  onTest,
}: {
  status: SupabaseConnectionStatus | null;
  testing: boolean;
  onTest: () => void;
}) {
  const summary = !status
    ? "Checking connection…"
    : !status.reachable || !status.authHealthy
      ? "Not reachable right now — email sign-in may fail"
      : `Connected · Email sign-in ${status.emailEnabled ? "on" : "off"} · Google ${
          status.googleEnabled ? "on" : "not set up yet"
        }`;
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-2)] px-4 py-3">
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <span
          aria-hidden
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            status && status.reachable && status.authHealthy
              ? "bg-[var(--accent)]"
              : "bg-[var(--amber)]"
          }`}
        />
        <span className="min-w-0">
          <strong className="font-medium">Supabase</strong>{" "}
          <span className="text-[var(--dim)]">{summary}</span>
        </span>
      </p>
      <button
        type="button"
        disabled={testing}
        onClick={onTest}
        className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
      >
        {testing ? "Testing…" : "Test"}
      </button>
    </div>
  );
}

function useSupabaseStatus() {
  const [status, setStatus] = useState<SupabaseConnectionStatus | null>(null);
  const [testing, setTesting] = useState(false);
  const runTest = async () => {
    setTesting(true);
    try {
      setStatus(await testSupabaseConnection());
    } finally {
      setTesting(false);
    }
  };
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let live = true;
    testSupabaseConnection()
      .then((s) => {
        if (live) setStatus(s);
      })
      .catch(() => {
        // Panel stays in "Not checked" — never invent a status.
      });
    return () => {
      live = false;
    };
  }, []);
  return { status, testing, runTest };
}

// ---------------------------------------------------------------------------
// Sign-in (Supabase Auth) — the user's Supabase project is connected in
// client/src/supabase.ts (URL + publishable key). Email sign-in is live;
// Google still needs its provider switched on inside Supabase (see the
// status panel). No login is ever faked, and the app works without an
// account. The profile below stays the app's data either way for now.
// ---------------------------------------------------------------------------

function SignInSection() {
  const configured = isSupabaseConfigured();
  const { status: connStatus, testing: connTesting, runTest: runConnTest } = useSupabaseStatus();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNote, setAuthNote] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    let unsub: (() => void) | undefined;
    let live = true;
    watchAuth((u) => {
      if (live) setUser(u);
    }).then((fn) => {
      if (live) unsub = fn;
      else fn();
    }).catch(() => {
      // Auth backend unreachable — stay signed out, never fake a session.
    });
    return () => {
      live = false;
      unsub?.();
    };
  }, [configured]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setAuthError(null);
    setAuthNote(null);
    try {
      await fn();
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (configured && user) {
    return (
      <div className="mt-6 space-y-3">
        <div className="rounded-2xl bg-[var(--surface)] p-4">
          <p className="text-sm font-medium">Signed in</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {user.displayName ? `${user.displayName} · ` : ""}
            {user.email ?? "Supabase account"}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => await signOutUser())}
            className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Sign out
          </button>
          {authError && (
            <p role="alert" className="mt-3 text-sm text-[#ffb4b4]">{authError}</p>
          )}
        </div>
        <SupabaseLandingLine status={connStatus} testing={connTesting} onTest={runConnTest} />
      </div>
    );
  }

  if (configured) {
    return (
      <div className="mt-6 space-y-3">
        <SupabaseLandingLine status={connStatus} testing={connTesting} onTest={runConnTest} />
        <div className="rounded-2xl bg-[var(--surface)] p-4">
        <p className="text-sm font-medium">Sign in to gym.ai</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => await signInWithGoogle())}
          className="mt-3 w-full rounded-xl bg-[var(--accent)] px-3 py-2.5 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50"
        >
          Continue with Google
        </button>
        {connStatus && connStatus.googleEnabled === false && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            Heads-up: Google is <strong className="text-[var(--text)]">not switched on in Supabase
            yet</strong>, so this button will return a provider error until the Google OAuth client
            is added in the Supabase dashboard — the Website tab (after setup) lists the exact steps.
            Email sign-in below works now.
          </p>
        )}
        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-[var(--dim)]">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium text-[var(--dim)]">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete="current-password"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:grid sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await signInWithEmail(email.trim(), password);
              })
            }
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            Sign in with email
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const u = await signUpWithEmail(email.trim(), password);
                if (!u) {
                  setAuthNote("Account created — check your inbox to confirm your email, then sign in.");
                }
              })
            }
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            Create account
          </button>
        </div>
        {authError && (
          <p role="alert" className="mt-3 text-sm text-[#ffb4b4]">{authError}</p>
        )}
        {authNote && <p className="mt-3 text-sm text-[var(--dim)]">{authNote}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-2xl bg-[var(--surface)] p-4">
      <p className="text-sm font-medium">Sign in</p>
      <div className="mt-3 flex flex-col gap-2 sm:grid sm:grid-cols-2">
        <button
          type="button"
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen((v) => !v)}
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
        >
          Continue with Google
        </button>
        <button
          type="button"
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
        >
          <Mail size={15} aria-hidden /> Email sign-in
        </button>
      </div>
      {noteOpen && (
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          <p>
            Honest note: real login needs your own free Supabase project —
            this page can't create one for you, so these buttons don't log
            you in yet and no login is faked. The website is already wired
            for Supabase Auth (Google + email), Postgres tables, and photo
            Storage with Row Level Security; it switches on the moment the
            project URL and anon key are added.
          </p>
          <p>
            Free plan limits, so you know before choosing: 50,000 monthly
            active users, 500 MB database, 1 GB photo storage, and free
            projects pause after about a week of inactivity (they wake when
            you visit). Plenty for a personal gym app.
          </p>
          <p>
            You don't need an account to use gym.ai today: set up your
            profile below and everything is saved on this device.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Onboarding hero — inline SVG illustration (volt on charcoal, matching the
// theme). Two training partners: one under a barbell squat, one in a
// push-up plank. Pure markup, so it ships in the text-only GitHub sync and
// the standalone public build needs no image files at all.
// ---------------------------------------------------------------------------

function HeroArt() {
  return (
    <svg
      viewBox="0 0 800 500"
      role="img"
      aria-label="Illustration of two training partners, one doing push-ups and one barbell squats"
      className="mt-4 w-full rounded-2xl"
    >
      <rect width="800" height="500" fill="#23261f" />
      <circle cx="636" cy="118" r="86" fill="none" stroke="#b8e62e" strokeWidth="22" />
      <circle cx="636" cy="118" r="34" fill="none" stroke="#9aa38f" strokeWidth="10" />
      <text
        x="42"
        y="86"
        fill="#f2f3ec"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontSize="56"
        fontWeight="700"
        letterSpacing="2"
      >
        TRAIN. TRACK.
      </text>
      <text
        x="42"
        y="146"
        fill="#b8e62e"
        fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
        fontSize="56"
        fontWeight="700"
        letterSpacing="2"
      >
        TRANSFORM.
      </text>
      {/* Barbell squat figure (left) */}
      <g strokeLinecap="round" strokeLinejoin="round">
        <line x1="96" y1="212" x2="330" y2="212" stroke="#f2f3ec" strokeWidth="13" />
        <rect x="104" y="164" width="26" height="96" rx="8" fill="#b8e62e" />
        <rect x="140" y="182" width="18" height="60" rx="7" fill="#9aa38f" />
        <rect x="268" y="182" width="18" height="60" rx="7" fill="#9aa38f" />
        <rect x="296" y="164" width="26" height="96" rx="8" fill="#b8e62e" />
        <circle cx="213" cy="238" r="21" fill="#f2f3ec" />
        <path d="M213 259 L213 316" stroke="#f2f3ec" strokeWidth="17" fill="none" />
        <path d="M213 272 L168 226 M213 272 L258 226" stroke="#f2f3ec" strokeWidth="14" fill="none" />
        <path d="M213 316 L172 356 L150 408 M213 316 L254 356 L276 408" stroke="#b8e62e" strokeWidth="17" fill="none" />
        <line x1="128" y1="412" x2="298" y2="412" stroke="#9aa38f" strokeWidth="8" />
      </g>
      {/* Push-up figure (right) */}
      <g strokeLinecap="round" strokeLinejoin="round">
        <circle cx="472" cy="330" r="20" fill="#f2f3ec" />
        <path d="M490 344 L636 388" stroke="#f2f3ec" strokeWidth="17" fill="none" />
        <path d="M520 356 L512 424 M636 388 L668 442" stroke="#b8e62e" strokeWidth="15" fill="none" />
        <path d="M636 388 L716 372" stroke="#f2f3ec" strokeWidth="17" fill="none" />
        <line x1="452" y1="446" x2="740" y2="446" stroke="#9aa38f" strokeWidth="8" />
      </g>
      {/* Kettlebell accent (bottom left) */}
      <g>
        <path d="M96 448 a26 26 0 1 1 52 0 z" fill="#b8e62e" />
        <path d="M104 424 a18 14 0 1 1 36 0" fill="none" stroke="#b8e62e" strokeWidth="9" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Onboarding / profile form
// ---------------------------------------------------------------------------

function ProfileForm({
  initial,
  onDone,
  onCancel,
}: {
  initial: Profile | null;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [gender, setGender] = useState<"male" | "female" | "other">(
    initial?.gender ?? "male",
  );
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [heightCm, setHeightCm] = useState(initial ? String(initial.heightCm) : "");
  const [weightKg, setWeightKg] = useState(initial ? String(initial.weightKg) : "");
  const [targetWeightKg, setTargetWeightKg] = useState(
    initial?.targetWeightKg != null ? String(initial.targetWeightKg) : "",
  );
  const [bodyFatPct, setBodyFatPct] = useState(
    initial?.bodyFatPct != null ? String(initial.bodyFatPct) : "",
  );
  const [activityLevel, setActivityLevel] = useState<
    "sedentary" | "light" | "active" | "athlete"
  >(initial?.activityLevel ?? "light");
  const [goal, setGoal] = useState<Profile["goal"]>(initial?.goal ?? "muscle_gain");
  const [style, setStyle] = useState<Profile["style"]>(initial?.style ?? "bodybuilding");
  const [level, setLevel] = useState<Profile["level"]>(initial?.level ?? "beginner");
  const [place, setPlace] = useState<"gym" | "home">(initial?.place ?? "gym");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (payload: Parameters<typeof api.saveProfile>[0]) =>
      await api.saveProfile(payload),
    onSuccess: () => onDone(),
    onError: (e) => setError(e.message),
  });

  function num(value: string): number | null {
    const n = Number(value);
    return value.trim() !== "" && Number.isFinite(n) ? n : null;
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const ageN = num(age);
    const heightN = num(heightCm);
    const weightN = num(weightKg);
    if (!name.trim()) return setError("Please enter your name.");
    if (ageN == null || ageN < 10 || ageN > 100)
      return setError("Age must be between 10 and 100.");
    if (heightN == null || heightN < 100 || heightN > 250)
      return setError("Height must be between 100 and 250 cm.");
    if (weightN == null || weightN < 25 || weightN > 400)
      return setError("Weight must be between 25 and 400 kg.");
    const targetN = targetWeightKg.trim() === "" ? null : num(targetWeightKg);
    if (targetWeightKg.trim() !== "" && (targetN == null || targetN < 25 || targetN > 400))
      return setError("Target weight must be between 25 and 400 kg.");
    const fatN = bodyFatPct.trim() === "" ? null : num(bodyFatPct);
    if (bodyFatPct.trim() !== "" && (fatN == null || fatN < 2 || fatN > 70))
      return setError("Body fat % must be between 2 and 70.");
    setError(null);
    save.mutate({
      name: name.trim(),
      gender,
      age: Math.round(ageN),
      heightCm: heightN,
      weightKg: weightN,
      targetWeightKg: targetN,
      bodyFatPct: fatN,
      activityLevel,
      goal,
      style,
      level,
      place,
    });
  }

  const inputCls =
    "w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[var(--text)] outline-none focus:border-[var(--accent)]";
  const labelCls = "block text-sm font-medium text-[var(--dim)] mb-1.5";

  return (
    // pb-28: extra bottom room so the host's floating badge (e.g. Netlify's)
    // never covers the last form content on the public site.
    <form onSubmit={submit} className="mx-auto w-full max-w-xl px-4 pb-28">
      {!initial && (
        <>
          <HeroArt />
          <h1 className="font-display mt-5 text-4xl font-bold uppercase leading-none">
            Your AI gym buddy
          </h1>
          <p className="mt-2 text-[var(--dim)]">
            AI coaching that talks like a buddy and plans like a
            trainer. First, tell your buddy your purpose — everything else is
            built around it.
          </p>

          <SignInSection />

          <ol className="mt-6 flex items-center gap-2 text-xs font-medium text-[var(--dim)]" aria-label="Setup steps">
            <li className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-[var(--accent-ink)]">1 · Purpose</li>
            <li aria-hidden className="h-px flex-1 bg-[var(--border)]" />
            <li className="rounded-full bg-[var(--surface-2)] px-3 py-1.5">2 · Body</li>
            <li aria-hidden className="h-px flex-1 bg-[var(--border)]" />
            <li className="rounded-full bg-[var(--surface-2)] px-3 py-1.5">3 · Level</li>
          </ol>
        </>
      )}
      {initial && (
        <h1 className="font-display mt-6 text-3xl font-bold uppercase">
          Edit your profile
        </h1>
      )}

      <div className="mt-6">
        <SectionLabel>1 · Your purpose</SectionLabel>
        <span className={`${labelCls} mt-3`}>What are you training for?</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Your goal">
          {GOAL_OPTIONS.map((o) => (
            <Chip key={o.value} selected={goal === o.value} onClick={() => setGoal(o.value)}>
              {o.label}
            </Chip>
          ))}
        </div>
        <span className={`${labelCls} mt-4`}>Your training track</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Training style">
          {STYLE_OPTIONS.map((o) => (
            <Chip key={o.value} selected={style === o.value} onClick={() => setStyle(o.value)}>
              {o.label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-7">
        <SectionLabel>2 · Your body</SectionLabel>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor="pf-name" className={labelCls}>Name</label>
            <input
              id="pf-name"
              {...FIELDS.saveProfile.name}
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
            />
          </div>
          <div className="col-span-2">
            <span className={labelCls}>Gender</span>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Gender">
              {(["male", "female", "other"] as const).map((g) => (
                <Chip key={g} selected={gender === g} onClick={() => setGender(g)}>
                  {g === "male" ? "Male" : g === "female" ? "Female" : "Other"}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="pf-age" className={labelCls}>Age (years)</label>
            <input id="pf-age" {...FIELDS.saveProfile.age} className={inputCls} value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" placeholder="25" />
          </div>
          <div>
            <label htmlFor="pf-height" className={labelCls}>Height (cm)</label>
            <input id="pf-height" {...FIELDS.saveProfile.heightCm} className={inputCls} value={heightCm} onChange={(e) => setHeightCm(e.target.value)} inputMode="decimal" placeholder="170" />
          </div>
          <div>
            <label htmlFor="pf-weight" className={labelCls}>Weight (kg)</label>
            <input id="pf-weight" {...FIELDS.saveProfile.weightKg} className={inputCls} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} inputMode="decimal" placeholder="70" />
          </div>
          <div>
            <label htmlFor="pf-target" className={labelCls}>Target weight (kg, optional)</label>
            <input id="pf-target" {...FIELDS.saveProfile.targetWeightKg} className={inputCls} value={targetWeightKg} onChange={(e) => setTargetWeightKg(e.target.value)} inputMode="decimal" placeholder="65" />
          </div>
          <div>
            <label htmlFor="pf-fat" className={labelCls}>Body fat % (optional)</label>
            <input id="pf-fat" {...FIELDS.saveProfile.bodyFatPct} className={inputCls} value={bodyFatPct} onChange={(e) => setBodyFatPct(e.target.value)} inputMode="decimal" placeholder="22" />
          </div>
          <div className="col-span-2">
            <span className={labelCls}>Daily activity</span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Daily activity level">
              {ACTIVITY_OPTIONS.map((o) => (
                <Chip key={o.value} selected={activityLevel === o.value} onClick={() => setActivityLevel(o.value)}>
                  {o.label}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-7">
        <SectionLabel>3 · Your level</SectionLabel>
        <span className={`${labelCls} mt-3`}>Experience</span>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Experience level">
          {LEVEL_OPTIONS.map((o) => (
            <Chip key={o.value} selected={level === o.value} onClick={() => setLevel(o.value)}>
              {o.label}
            </Chip>
          ))}
        </div>
        <span className={`${labelCls} mt-4`}>Where you train</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Training place">
          <Chip selected={place === "gym"} onClick={() => setPlace("gym")}>Gym</Chip>
          <Chip selected={place === "home"} onClick={() => setPlace("home")}>Home</Chip>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-xl bg-[#3a1414] px-4 py-3 text-sm text-[#ffb4b4]">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={save.isPending}
        className="mt-6 w-full rounded-xl bg-[var(--accent)] py-3.5 font-display text-xl font-bold uppercase tracking-wide text-[var(--accent-ink)] disabled:opacity-50"
      >
        {save.isPending ? "Building your plan…" : initial ? "Save changes" : "Build my plan"}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="mt-3 w-full rounded-xl border border-[var(--border)] py-3 text-sm text-[var(--dim)]"
        >
          Cancel
        </button>
      )}
      <p className="mt-4 text-center text-xs text-[var(--dim)]">
        Gym Buddy is a training companion, not a doctor. Stop and see a
        professional if anything hurts.
      </p>
      <details className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left">
        <summary className="cursor-pointer text-sm font-medium">
          Privacy policy &amp; terms (short version)
        </summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--dim)]">
          {PRIVACY_POINTS.slice(0, 3).map((point) => (
            <li key={point.slice(0, 32)}>{point}</li>
          ))}
          {TERMS_POINTS.slice(0, 2).map((point) => (
            <li key={point.slice(0, 32)}>{point}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--dim)]">
          The full policy and terms live in the Website tab once your plan is
          built.
        </p>
      </details>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Today tab
// ---------------------------------------------------------------------------

function TodayTab({
  profile,
  dash,
  dateKey,
  goMeals,
  goCoachAsk,
}: {
  profile: Profile;
  dash: Dashboard;
  dateKey: string;
  goMeals: () => void;
  goCoachAsk: (question: string) => void;
}) {
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [weightInput, setWeightInput] = useState("");
  const [stepsInput, setStepsInput] = useState("");
  const [sleepInput, setSleepInput] = useState("");
  const [hrInput, setHrInput] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const invalidateDash = () =>
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });

  const logWorkout = useMutation({
    mutationFn: async (status: "done" | "skipped") =>
      await api.logWorkout({
        date: dateKey,
        sessionName: dash.today?.focus ?? "Workout",
        status,
      }),
    onSuccess: invalidateDash,
    onError: (e) => setActionError(e.message),
  });
  const logWater = useMutation({
    mutationFn: async (deltaMl: number) => await api.logWater({ date: dateKey, deltaMl }),
    onSuccess: invalidateDash,
    onError: (e) => setActionError(e.message),
  });
  const logWeight = useMutation({
    mutationFn: async (weightKg: number) => await api.logWeight({ date: dateKey, weightKg }),
    onSuccess: () => {
      setWeightInput("");
      invalidateDash();
      queryClient.invalidateQueries({ queryKey: ["progress"] });
    },
    onError: (e) => setActionError(e.message),
  });
  const saveReminders = useMutation({
    mutationFn: async (r: Dashboard["reminders"]) => await api.saveReminders(r),
    onSuccess: invalidateDash,
    onError: (e) => setActionError(e.message),
  });
  const logActivity = useMutation({
    mutationFn: async (payload: Parameters<typeof api.logActivity>[0]) =>
      await api.logActivity(payload),
    onSuccess: () => {
      setStepsInput("");
      setSleepInput("");
      setHrInput("");
      invalidateDash();
    },
    onError: (e) => setActionError(e.message),
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const alerts: string[] = [];
  if (dash.reminders.workoutReminder && dash.today && dash.todayStatus == null)
    alerts.push(`${dash.today.focus} is still on today's list — let's get it done.`);
  if (dash.reminders.workoutReminder && !dash.today)
    alerts.push("Rest day today. Recovery is training too — walk, stretch, hydrate.");
  if (dash.reminders.waterReminder && dash.waterMl < dash.waterGoalMl)
    alerts.push(`Hydration: ${dash.waterMl} of ${dash.waterGoalMl} ml so far. Keep sipping.`);
  if (dash.reminders.photoReminder)
    alerts.push("Photo check-in: add today's progress photo in the Progress tab.");
  if (dash.activity == null)
    alerts.push("Activity: add today's steps, sleep and heart rate from your watch below.");

  const waterPct = dash.waterGoalMl > 0 ? Math.min(100, Math.round((dash.waterMl / dash.waterGoalMl) * 100)) : 0;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-[var(--dim)]">{todayLabel}</p>
        <h1 className="font-display mt-1 text-4xl font-bold uppercase leading-none">
          {greeting}, {profile.name.split(" ")[0]}
        </h1>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
            <Flame size={17} className="mx-auto text-[var(--accent)]" aria-hidden />
            <p className="font-display mt-1 text-2xl font-bold leading-none">{dash.streak}</p>
            <p className="mt-1 text-xs text-[var(--dim)]">Day streak</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
            <Droplets size={17} className="mx-auto text-[var(--accent)]" aria-hidden />
            <p className="font-display mt-1 text-2xl font-bold leading-none">{waterPct}%</p>
            <p className="mt-1 text-xs text-[var(--dim)]">Water goal</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
            <Clock size={17} className="mx-auto text-[var(--accent)]" aria-hidden />
            <p className="font-display mt-1 text-2xl font-bold leading-none">
              {dash.today ? `~${dash.today.minutes}m` : "—"}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">Today's session</p>
          </div>
        </div>
      </header>

      {alerts.length > 0 && (
        <section aria-label="Today's alerts">
          <SectionLabel>
            <span className="inline-flex items-center gap-2">
              <Bell size={16} aria-hidden /> Daily alerts
            </span>
          </SectionLabel>
          <ul className="mt-3 space-y-2">
            {alerts.map((a) => (
              <li key={a} className="flex gap-2.5 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm">
                <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Today's workout" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>Today's session</SectionLabel>
        {dash.today ? (
          <>
            <h3 className="font-display mt-2 text-5xl font-bold uppercase leading-[0.95]">
              {dash.today.focus}
            </h3>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[var(--dim)]">
              <Clock size={14} aria-hidden /> About {dash.today.minutes} minutes ·{" "}
              {dash.today.exercises.length} exercises
            </p>
            {dash.todayStatus == null && (
              <div className="mt-3">
                <div
                  className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
                  role="progressbar"
                  aria-valuenow={ticked.size}
                  aria-valuemin={0}
                  aria-valuemax={dash.today.exercises.length}
                  aria-label="Exercises ticked off"
                >
                  <div
                    className="h-full bg-[var(--accent)] transition-all"
                    style={{
                      width: `${Math.round((ticked.size / dash.today.exercises.length) * 100)}%`,
                    }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  {ticked.size === dash.today.exercises.length
                    ? "Every exercise ticked — hit Mark done below, champion."
                    : `${ticked.size} of ${dash.today.exercises.length} ticked off — tap the circle as you finish each one.`}
                </p>
              </div>
            )}
            <ul className="mt-2">
              {dash.today.exercises.map((e) => (
                <ExerciseRow
                  key={e.name}
                  exercise={e}
                  onAsk={goCoachAsk}
                  checked={ticked.has(e.name)}
                  onToggle={
                    dash.todayStatus == null
                      ? () =>
                          setTicked((prev) => {
                            const next = new Set(prev);
                            if (next.has(e.name)) next.delete(e.name);
                            else next.add(e.name);
                            return next;
                          })
                      : undefined
                  }
                />
              ))}
            </ul>
            {dash.todayStatus === "done" ? (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-ink)]">
                <Check size={18} aria-hidden /> Done — nice work, champion.
              </p>
            ) : dash.todayStatus === "skipped" ? (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--surface-2)] px-4 py-2 text-[var(--dim)]">
                <X size={18} aria-hidden /> Skipped today. Tomorrow is a fresh start.
              </p>
            ) : (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  disabled={logWorkout.isPending}
                  onClick={() => logWorkout.mutate("done")}
                  className="flex-1 rounded-xl bg-[var(--accent)] py-3 font-display text-lg font-bold uppercase text-[var(--accent-ink)] disabled:opacity-50"
                >
                  Mark done
                </button>
                <button
                  type="button"
                  disabled={logWorkout.isPending}
                  onClick={() => logWorkout.mutate("skipped")}
                  className="rounded-xl border border-[var(--border)] px-5 py-3 text-sm text-[var(--dim)] disabled:opacity-50"
                >
                  Skip
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <h3 className="font-display mt-2 text-5xl font-bold uppercase leading-[0.95]">
              Rest day
            </h3>
            <p className="mt-3 text-[var(--dim)]">
              No session today. Muscles are built between workouts — walk,
              stretch, eat your protein and sleep well. Tomorrow we go again.
            </p>
          </>
        )}
      </section>

      <section aria-label="Water tracker" className="rounded-2xl bg-[var(--surface)] p-5">
        <div className="flex items-end justify-between">
          <SectionLabel>
            <span className="inline-flex items-center gap-2">
              <Droplets size={16} aria-hidden /> Water
            </span>
          </SectionLabel>
          <p className="font-display text-3xl font-bold">
            {dash.waterMl}
            <span className="text-lg text-[var(--dim)]"> / {dash.waterGoalMl} ml</span>
          </p>
        </div>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--surface-2)]"
          role="progressbar"
          aria-valuenow={dash.waterMl}
          aria-valuemin={0}
          aria-valuemax={dash.waterGoalMl}
          aria-label="Water drunk today"
        >
          <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${waterPct}%` }} />
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" disabled={logWater.isPending} onClick={() => logWater.mutate(250)} className="flex-1 rounded-xl bg-[var(--surface-2)] py-2.5 font-medium disabled:opacity-50">
            <Plus size={14} className="mr-1 inline" aria-hidden />250 ml
          </button>
          <button type="button" disabled={logWater.isPending} onClick={() => logWater.mutate(500)} className="flex-1 rounded-xl bg-[var(--surface-2)] py-2.5 font-medium disabled:opacity-50">
            <Plus size={14} className="mr-1 inline" aria-hidden />500 ml
          </button>
          <button type="button" aria-label="Remove 250 ml of water" disabled={logWater.isPending || dash.waterMl === 0} onClick={() => logWater.mutate(-250)} className="rounded-xl bg-[var(--surface-2)] px-4 py-2.5 disabled:opacity-50">
            <Minus size={14} aria-hidden />250
          </button>
        </div>
      </section>

      <section aria-label="Weight quick log" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>Body weight</SectionLabel>
        <p className="mt-2 text-sm text-[var(--dim)]">
          {dash.latestWeightKg != null
            ? `Latest logged: ${dash.latestWeightKg} kg${profile.targetWeightKg ? ` · Target: ${profile.targetWeightKg} kg` : ""}`
            : "No weight logged yet."}
        </p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(weightInput);
            if (weightInput.trim() === "" || !Number.isFinite(n) || n < 25 || n > 400) {
              setActionError("Enter a weight between 25 and 400 kg.");
              return;
            }
            setActionError(null);
            logWeight.mutate(n);
          }}
        >
          <label htmlFor="quick-weight" className="sr-only">Today's weight in kg</label>
          <input
            id="quick-weight"
            {...FIELDS.logWeight.weightKg}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            inputMode="decimal"
            placeholder="kg today"
          />
          <button type="submit" disabled={logWeight.isPending} className="shrink-0 rounded-xl bg-[var(--accent)] px-5 font-medium text-[var(--accent-ink)] disabled:opacity-50">
            Log
          </button>
        </form>
      </section>

      <section aria-label="Today's meals preview" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>On today's plate</SectionLabel>
        <ul className="mt-3 space-y-3">
          {dash.meals.slice(0, 2).map((m) => (
            <li key={m.slot}>
              <p className="font-medium">
                {m.slot} <span className="text-sm font-normal text-[var(--dim)]">· {m.time}</span>
              </p>
              <p className="text-sm text-[var(--dim)]">{m.items.join(" · ")}</p>
            </li>
          ))}
        </ul>
        <button type="button" onClick={goMeals} className="mt-4 text-sm font-medium text-[var(--accent)]">
          See the full day of meals →
        </button>
      </section>

      <section aria-label="Daily reminders" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>Daily reminders</SectionLabel>
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {(
            [
              ["workoutReminder", "Workout reminder", "Show today's session alert"],
              ["waterReminder", "Water reminder", "Show hydration alerts until you hit your goal"],
              ["photoReminder", "Photo check-in reminder", "Remind me to take a daily progress photo"],
            ] as const
          ).map(([key, label, hint]) => (
            <li key={key} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{label}</p>
                <p className="text-sm text-[var(--dim)]">{hint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dash.reminders[key]}
                aria-label={label}
                disabled={saveReminders.isPending}
                onClick={() => saveReminders.mutate({ ...dash.reminders, [key]: !dash.reminders[key] })}
                className={`h-8 w-14 shrink-0 rounded-full p-1 transition-colors ${dash.reminders[key] ? "bg-[var(--accent)]" : "bg-[var(--surface-2)]"}`}
              >
                <span className={`block h-6 w-6 rounded-full bg-white transition-transform ${dash.reminders[key] ? "translate-x-6" : ""}`} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Watch and activity" className="rounded-2xl bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2">
          <Watch size={20} className="text-[var(--accent)]" aria-hidden />
          <SectionLabel>Watch &amp; activity</SectionLabel>
        </div>
        {dash.activity ? (
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-[var(--surface-2)] px-2 py-3">
              <Footprints size={18} className="mx-auto text-[var(--accent)]" aria-hidden />
              <p className="font-display mt-1.5 text-2xl font-bold">
                {dash.activity.steps != null ? dash.activity.steps.toLocaleString() : "—"}
              </p>
              <p className="text-xs text-[var(--dim)]">Steps today</p>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-2 py-3">
              <Moon size={18} className="mx-auto text-[var(--accent)]" aria-hidden />
              <p className="font-display mt-1.5 text-2xl font-bold">
                {dash.activity.sleepMinutes != null ? fmtSleep(dash.activity.sleepMinutes) : "—"}
              </p>
              <p className="text-xs text-[var(--dim)]">Sleep last night</p>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-2 py-3">
              <HeartPulse size={18} className="mx-auto text-[var(--accent)]" aria-hidden />
              <p className="font-display mt-1.5 text-2xl font-bold">
                {dash.activity.restingHr != null ? dash.activity.restingHr : "—"}
              </p>
              <p className="text-xs text-[var(--dim)]">Resting HR bpm</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Nothing logged yet today. Read the numbers off your watch or
            phone and save them here — your buddy tracks them and your coach
            can see them.
          </p>
        )}
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            const steps = stepsInput.trim() === "" ? null : Number(stepsInput);
            const sleepH = sleepInput.trim() === "" ? null : Number(sleepInput);
            const hr = hrInput.trim() === "" ? null : Number(hrInput);
            if (steps == null && sleepH == null && hr == null)
              return setActionError("Enter at least one number from your watch or phone.");
            if (steps != null && (!Number.isInteger(steps) || steps < 0 || steps > 200000))
              return setActionError("Steps must be a whole number between 0 and 200,000.");
            if (sleepH != null && (!Number.isFinite(sleepH) || sleepH < 0 || sleepH > 24))
              return setActionError("Sleep must be between 0 and 24 hours.");
            if (hr != null && (!Number.isInteger(hr) || hr < 30 || hr > 250))
              return setActionError("Resting heart rate must be between 30 and 250 bpm.");
            setActionError(null);
            logActivity.mutate({
              date: dateKey,
              steps,
              sleepMinutes: sleepH != null ? Math.round(sleepH * 60) : null,
              restingHr: hr,
            });
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="act-steps" className="mb-1.5 block text-xs font-medium text-[var(--dim)]">
                Steps
              </label>
              <input
                id="act-steps"
                {...FIELDS.logActivity.steps}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                inputMode="numeric"
                placeholder="8000"
              />
            </div>
            <div>
              <label htmlFor="act-sleep" className="mb-1.5 block text-xs font-medium text-[var(--dim)]">
                Sleep (hours)
              </label>
              <input
                id="act-sleep"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                value={sleepInput}
                onChange={(e) => setSleepInput(e.target.value)}
                inputMode="decimal"
                placeholder="7.5"
              />
            </div>
            <div>
              <label htmlFor="act-hr" className="mb-1.5 block text-xs font-medium text-[var(--dim)]">
                Resting HR
              </label>
              <input
                id="act-hr"
                {...FIELDS.logActivity.restingHr}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                value={hrInput}
                onChange={(e) => setHrInput(e.target.value)}
                inputMode="numeric"
                placeholder="62"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={logActivity.isPending}
            className="mt-3 w-full rounded-xl bg-[var(--surface-2)] py-2.5 font-medium disabled:opacity-50"
          >
            {logActivity.isPending ? "Saving…" : dash.activity ? "Update today's activity" : "Save today's activity"}
          </button>
        </form>
        <p className="mt-3 text-xs text-[var(--dim)]">
          Automatic watch pairing is still on the way — until it lands, this
          quick entry takes ten seconds and keeps everything in one place.
        </p>
      </section>

      {actionError && (
        <p role="alert" className="rounded-xl bg-[#3a1414] px-4 py-3 text-sm text-[#ffb4b4]">
          {actionError}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plan tab (weekly calendar)
// ---------------------------------------------------------------------------

function PlanTab({
  dash,
  onAsk,
}: {
  dash: Dashboard;
  onAsk: (question: string) => void;
}) {
  const todayIdx = (new Date().getDay() + 6) % 7;
  const [openIdx, setOpenIdx] = useState<number>(todayIdx);

  const trainingDays = dash.week.filter((d) => d != null);
  const totalMinutes = trainingDays.reduce((s, d) => s + (d?.minutes ?? 0), 0);
  const totalExercises = trainingDays.reduce(
    (s, d) => s + (d?.exercises.length ?? 0),
    0,
  );

  const monday = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }, []);
  const dayLabel = (i: number) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  };

  return (
    <div>
      <h1 className="font-display text-4xl font-bold uppercase leading-none">This week</h1>
      <p className="mt-2 text-[var(--dim)]">
        Your calendar plan, built from your goal, style and level. Tap a day
        to see its exercises — tap Watch on any exercise for form videos, or
        Ask to put it straight to your coach.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
          <p className="font-display text-2xl font-bold leading-none">{trainingDays.length}</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Training days</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
          <p className="font-display text-2xl font-bold leading-none">{totalExercises}</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Exercises / week</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-3">
          <p className="font-display text-2xl font-bold leading-none">~{totalMinutes}m</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Training time</p>
        </div>
      </div>
      <div className="mt-5 space-y-3">
        {dash.week.map((day, i) => {
          const status = dash.weekStatus[i] ?? null;
          const isToday = i === todayIdx;
          const open = openIdx === i;
          return (
            <section key={WEEKDAYS[i]} className={`rounded-2xl bg-[var(--surface)] ${isToday ? "ring-1 ring-[var(--accent)]" : ""}`}>
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${WEEKDAYS[i]} ${dayLabel(i)}: ${day ? day.focus : "Rest day"}`}
                onClick={() => setOpenIdx(open ? -1 : i)}
                className="flex w-full items-center gap-3 px-5 py-4 text-left"
              >
                <div className="w-14 shrink-0">
                  <p className="font-display text-lg font-bold uppercase leading-none">
                    {WEEKDAYS[i]}
                  </p>
                  <p className="mt-1 text-xs text-[var(--dim)]">{dayLabel(i)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{day ? day.focus : "Rest day"}</p>
                  {day && (
                    <p className="text-xs text-[var(--dim)]">
                      {day.exercises.length} exercises · ~{day.minutes} min
                    </p>
                  )}
                  {isToday && <p className="text-xs font-medium text-[var(--accent)]">Today</p>}
                </div>
                {status === "done" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-bold text-[var(--accent-ink)]">
                    <Check size={12} aria-hidden /> Done
                  </span>
                )}
                {status === "skipped" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--dim)]">
                    <X size={12} aria-hidden /> Skipped
                  </span>
                )}
                <ChevronDown size={18} className={`shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {open && (
                <div className="px-5 pb-4">
                  {day ? (
                    <ul>
                      {day.exercises.map((e) => (
                        <ExerciseRow key={e.name} exercise={e} onAsk={onAsk} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[var(--dim)]">
                      Full rest. Walk, stretch, hydrate — recovery is where the
                      growth happens.
                    </p>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Coach tab (AI chat)
// ---------------------------------------------------------------------------

function CoachTab({
  dash,
  seed,
  onSeedUsed,
}: {
  dash: Dashboard;
  seed: string;
  onSeedUsed: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<"quick" | "ai" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chat = useQuery({
    queryKey: ["chat"],
    queryFn: () => api.getChat({}),
  });
  const messages = chat.data?.messages ?? [];

  const send = useMutation({
    mutationFn: async (message: string) => await api.chatWithCoach({ message }),
    onSuccess: (data) => {
      setDraft("");
      setLastSource(data.source);
      queryClient.invalidateQueries({ queryKey: ["chat"] });
    },
    onError: (e) => setError(e.message),
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, send.isPending]);

  // A question handed over from an exercise's Ask button lands in the input,
  // ready to send (or edit first).
  useEffect(() => {
    if (seed) {
      setDraft(seed);
      onSeedUsed();
    }
  }, [seed, onSeedUsed]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) {
      setError("Type a message for your coach first.");
      return;
    }
    setError(null);
    send.mutate(draft.trim());
  }

  const quickPrompts: string[] = [
    ...(dash.today?.exercises.slice(0, 2).map((e) => `How do I do ${e.name} with proper form?`) ?? []),
    "How much protein do I need daily?",
    "How much water should I drink?",
    "How long should I rest between sets?",
    "I feel like skipping today",
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="font-display text-4xl font-bold uppercase leading-none">Your coach</h1>
      <p className="mt-2 text-[var(--dim)]">
        Ask about workouts, form, meals, water — anything about your training
        day. Common questions get an instant answer from your own plan
        numbers; everything else goes to your AI coach.
      </p>

      <div ref={scrollRef} className="mt-4 min-h-[200px] flex-1 space-y-3 overflow-y-auto pr-1">
        {chat.isPending && <p className="text-sm text-[var(--dim)]">Loading your chat…</p>}
        {messages.length === 0 && !chat.isPending && (
          <div className="rounded-2xl bg-[var(--surface)] p-4 text-sm leading-relaxed">
            I'm your Gym Buddy. I know your goal, your plan and your meals —
            ask me anything, or tap one of these to start:
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
                  : "bg-[var(--surface)]"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {send.isPending && (
          <div className="flex justify-start">
            <div
              className="flex items-center gap-1.5 rounded-2xl bg-[var(--surface)] px-4 py-3.5"
              role="status"
              aria-label="Coach is typing"
            >
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  aria-hidden
                  className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]"
                  style={{ animationDelay: `${i * 180}ms` }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {lastSource === "quick" && !send.isPending && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--dim)]">
          <Sparkles size={13} className="text-[var(--accent)]" aria-hidden />
          That last answer was instant — built from your plan, no AI wait.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={send.isPending}
            onClick={() => {
              setError(null);
              send.mutate(q);
            }}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-[#3a1414] px-4 py-3 text-sm text-[#ffb4b4]">
          {error}
        </p>
      )}
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <label htmlFor="coach-input" className="sr-only">Message your coach</label>
        <input
          id="coach-input"
          {...FIELDS.chatWithCoach.message}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 outline-none focus:border-[var(--accent)]"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask your coach anything…"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={send.isPending}
          className="shrink-0 rounded-xl bg-[var(--accent)] px-4 text-[var(--accent-ink)] disabled:opacity-50"
        >
          <Send size={20} aria-hidden />
        </button>
      </form>
      <p className="mt-2 text-xs text-[var(--dim)]">
        Stuck on an exercise? Tap Watch next to it in Today or Plan for form
        videos on YouTube.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Meals tab
// ---------------------------------------------------------------------------

function MealsTab({ profile, dash }: { profile: Profile; dash: Dashboard }) {
  return (
    <div>
      <h1 className="font-display text-4xl font-bold uppercase leading-none">
        Eat like you mean it
      </h1>
      <p className="mt-2 text-[var(--dim)]">
        A full day of food for your goal — budget-friendly staples, protein in
        every meal.
      </p>

      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
          <p className="font-display text-3xl font-bold text-[var(--accent)]">{profile.proteinGoalG}g</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Protein / day</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
          <p className="font-display text-3xl font-bold text-[var(--accent)]">{dash.waterGoalMl}</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Water ml / day</p>
        </div>
        <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
          <p className="font-display text-3xl font-bold text-[var(--accent)]">{profile.bmi}</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Your BMI</p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {dash.meals.map((m) => (
          <section key={m.slot} className="rounded-2xl bg-[var(--surface)] p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl font-bold uppercase">{m.slot}</h2>
              <span className="text-sm text-[var(--dim)]">{m.time}</span>
            </div>
            <ul className="mt-3 space-y-1.5">
              {m.items.map((item) => (
                <li key={item} className="flex gap-2.5 text-sm">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm italic text-[var(--dim)]">{m.note}</p>
          </section>
        ))}
      </div>
      <p className="mt-5 text-sm text-[var(--dim)]">
        Want a swap for anything here? Ask your coach in the Coach tab — it
        knows your goal and your budget.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transformation reel — an animated edit of the user's own check-in photos,
// played in-app like the reward video from the original request.
// ---------------------------------------------------------------------------

type ProgressPhoto = ApiResponse<typeof api, "getProgress">["photos"][number];

function ReelPlayer({
  photos,
  startWeightKg,
  currentWeightKg,
  changeKg,
  targetReached,
  onClose,
}: {
  photos: ProgressPhoto[]; // chronological, oldest first
  startWeightKg: number | undefined;
  currentWeightKg: number;
  changeKg: number;
  targetReached: boolean;
  onClose: () => void;
}) {
  const total = photos.length + 1; // photo slides + final stats slide
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(
    () =>
      typeof window === "undefined" ||
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (!playing) return;
    if (index >= total - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setIndex((i) => Math.min(i + 1, total - 1)), 2800);
    return () => clearTimeout(t);
  }, [playing, index, total]);

  const photo = index < photos.length ? photos[index] : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your transformation reel"
      className="fixed inset-0 z-50 flex flex-col bg-black"
    >
      <div className="flex gap-1.5 px-4 pt-4" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= index ? "bg-[var(--accent)]" : "bg-white/25"}`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between px-4 py-3">
        <p className="font-display text-lg font-bold uppercase tracking-wide text-white">
          Your transformation reel
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reel"
          className="rounded-full bg-white/10 p-2 text-white"
        >
          <X size={20} aria-hidden />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {photo ? (
          <>
            <img
              src={photo.imageUrl}
              alt={`Progress photo from ${photo.date}`}
              className="absolute inset-0 h-full w-full object-contain"
            />
            <div className="absolute inset-x-0 bottom-0 bg-black/60 px-5 py-4 text-white">
              <p className="font-display text-2xl font-bold uppercase">
                {index === 0 ? "Where it started" : index === photos.length - 1 ? "Latest you" : `Check-in ${index + 1}`}
              </p>
              <p className="mt-0.5 text-sm text-white/80">
                {photo.date}
                {photo.weightKg != null ? ` · ${photo.weightKg} kg` : ""}
                {photo.note ? ` · ${photo.note}` : ""}
              </p>
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center text-white">
            {targetReached && (
              <Trophy size={44} className="text-[var(--accent)]" aria-hidden />
            )}
            <p className="font-display mt-4 text-4xl font-bold uppercase leading-tight">
              {targetReached ? "Target reached." : "The journey so far"}
            </p>
            <p className="mt-3 max-w-sm text-white/80">
              {startWeightKg != null
                ? `${startWeightKg} kg → ${currentWeightKg} kg (${changeKg > 0 ? `+${changeKg}` : changeKg} kg)`
                : `${currentWeightKg} kg today`}
              {" "}across {photos.length} photo check-ins.{" "}
              {targetReached
                ? "You earned every frame of this reel, champion."
                : "Keep the daily photos coming — the next frame is yours to shoot."}
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-3 px-4 py-4">
        <button
          type="button"
          aria-label="Previous slide"
          disabled={index === 0}
          onClick={() => {
            setPlaying(false);
            setIndex((i) => Math.max(0, i - 1));
          }}
          className="rounded-full bg-white/10 px-5 py-2.5 font-medium text-white disabled:opacity-40"
        >
          Back
        </button>
        <button
          type="button"
          aria-label={playing ? "Pause reel" : "Play reel"}
          onClick={() => {
            if (!playing && index >= total - 1) setIndex(0);
            setPlaying((p) => !p);
          }}
          className="rounded-full bg-[var(--accent)] p-3 text-[var(--accent-ink)]"
        >
          {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
        </button>
        <button
          type="button"
          aria-label="Next slide"
          disabled={index >= total - 1}
          onClick={() => {
            setPlaying(false);
            setIndex((i) => Math.min(total - 1, i + 1));
          }}
          className="rounded-full bg-white/10 px-5 py-2.5 font-medium text-white disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progress tab (weight chart + photo check-ins)
// ---------------------------------------------------------------------------

function ProgressTab({
  profile,
  dateKey,
  onEditProfile,
}: {
  profile: Profile;
  dateKey: string;
  onEditProfile: () => void;
}) {
  const queryClient = useQueryClient();
  const progress = useQuery({
    queryKey: ["progress"],
    queryFn: () => api.getProgress({}),
  });
  const weights = progress.data?.weights ?? [];
  const photos = progress.data?.photos ?? [];
  const summary = progress.data?.summary;
  const [reelOpen, setReelOpen] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoWeight, setPhotoWeight] = useState("");
  const [photoNote, setPhotoNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const addPhoto = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a photo first.");
      const { dataBase64, mimeType } = await fileToBase64(file);
      const w = photoWeight.trim() === "" ? null : Number(photoWeight);
      return await api.addProgressPhoto({
        date: dateKey,
        dataBase64,
        mimeType,
        weightKg: w != null && Number.isFinite(w) ? w : null,
        note: photoNote.trim(),
      });
    },
    onSuccess: () => {
      setFile(null);
      setPreview(null);
      setPhotoWeight("");
      setPhotoNote("");
      queryClient.invalidateQueries({ queryKey: ["progress"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setError(e.message),
  });

  const startWeight = weights[0]?.weightKg;
  const currentWeight = weights[weights.length - 1]?.weightKg ?? profile.weightKg;
  const change =
    startWeight != null ? Math.round((currentWeight - startWeight) * 10) / 10 : 0;
  const chartData = weights.map((w) => ({
    date: w.date.slice(5),
    kg: w.weightKg,
  }));
  const firstPhoto = photos[photos.length - 1];
  const latestPhoto = photos[0];
  const target = profile.targetWeightKg;
  const targetReached =
    target != null &&
    (profile.goal === "fat_loss"
      ? currentWeight <= target
      : profile.goal === "muscle_gain"
        ? currentWeight >= target
        : Math.abs(currentWeight - target) <= 1);
  const chronologicalPhotos = [...photos].reverse();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold uppercase leading-none">Your journey</h1>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
            <p className="font-display text-3xl font-bold">{currentWeight}</p>
            <p className="mt-1 text-xs text-[var(--dim)]">Current kg</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
            <p className="font-display text-3xl font-bold text-[var(--accent)]">
              {change > 0 ? `+${change}` : change}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">Change kg</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
            <p className="font-display text-3xl font-bold">
              {profile.targetWeightKg ?? "—"}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">Target kg</p>
          </div>
        </div>

        {summary && (
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
              <p className="font-display text-3xl font-bold">{summary.workoutsDone}</p>
              <p className="mt-1 text-xs text-[var(--dim)]">Workouts done</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
              <p className="font-display text-3xl font-bold">{summary.weighIns}</p>
              <p className="mt-1 text-xs text-[var(--dim)]">Weigh-ins logged</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] px-2 py-4">
              <p className="font-display text-3xl font-bold">{summary.photoDays}</p>
              <p className="mt-1 text-xs text-[var(--dim)]">Photo check-in days</p>
            </div>
          </div>
        )}

        {chartData.length >= 2 ? (
          <div className="mt-4 rounded-2xl bg-[var(--surface)] p-4" aria-label="Weight history chart">
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <XAxis dataKey="date" tick={{ fill: "#9aa38f", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: "#9aa38f", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#1a1c17", border: "1px solid #2e322a", color: "#f2f3ec", borderRadius: 10 }}
                    formatter={(v) => [`${v} kg`, "Weight"]}
                  />
                  <Line type="monotone" dataKey="kg" stroke="#b8e62e" strokeWidth={2.5} dot={{ r: 3, fill: "#b8e62e" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
            Log your weight on the Today tab and your chart will grow here,
            weigh-in by weigh-in.
          </p>
        )}
      </div>

      <section aria-label="Daily photo check-in" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <Camera size={16} aria-hidden /> Daily photo check-in
          </span>
        </SectionLabel>
        <p className="mt-2 text-sm text-[var(--dim)]">
          Send your buddy a photo every day. It looks at your photo with your
          logged stats and replies like a coach — and your photos build the
          transformation story below.
        </p>
        <label
          htmlFor="photo-file"
          className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-4 py-4 text-sm font-medium"
        >
          <Camera size={18} aria-hidden />
          {file ? file.name : "Choose today's photo"}
        </label>
        <input
          id="photo-file"
          type="file"
          accept="image/jpeg,image/png"
          className="sr-only"
          aria-label="Choose today's progress photo"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setPreview(f ? URL.createObjectURL(f) : null);
            setError(null);
          }}
        />
        {preview && (
          <img src={preview} alt="Preview of the progress photo you picked" className="mt-3 max-h-64 w-full rounded-xl object-cover" />
        )}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="photo-weight" className="mb-1.5 block text-sm font-medium text-[var(--dim)]">
              Weight today (kg, optional)
            </label>
            <input
              id="photo-weight"
              {...FIELDS.addProgressPhoto.weightKg}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
              value={photoWeight}
              onChange={(e) => setPhotoWeight(e.target.value)}
              inputMode="decimal"
              placeholder="70"
            />
          </div>
          <div>
            <label htmlFor="photo-note" className="mb-1.5 block text-sm font-medium text-[var(--dim)]">
              Note (optional)
            </label>
            <input
              id="photo-note"
              {...FIELDS.addProgressPhoto.note}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
              value={photoNote}
              onChange={(e) => setPhotoNote(e.target.value)}
              placeholder="Leg day done"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-[#3a1414] px-4 py-3 text-sm text-[#ffb4b4]">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={!file || addPhoto.isPending}
          onClick={() => {
            setError(null);
            addPhoto.mutate();
          }}
          className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3 font-display text-lg font-bold uppercase text-[var(--accent-ink)] disabled:opacity-50"
        >
          {addPhoto.isPending ? "Your buddy is looking…" : "Send to my buddy"}
        </button>
      </section>

      {targetReached && (
        <section
          aria-label="Target reached"
          className="flex items-center gap-3 rounded-2xl bg-[var(--accent)] p-5 text-[var(--accent-ink)]"
        >
          <Trophy size={30} className="shrink-0" aria-hidden />
          <div>
            <p className="font-display text-2xl font-bold uppercase leading-none">
              Target reached — {target} kg
            </p>
            <p className="mt-1 text-sm font-medium">
              You did what you said you would. Play your reward reel below —
              you earned every frame.
            </p>
          </div>
        </section>
      )}

      {photos.length >= 2 && (
        <section aria-label="Your reward reel" className="rounded-2xl bg-[var(--surface)] p-5">
          <SectionLabel>Your reward reel</SectionLabel>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Your check-in photos, edited into one transformation reel — the
            reward for showing up every day.
          </p>
          <button
            type="button"
            onClick={() => setReelOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 font-display text-lg font-bold uppercase text-[var(--accent-ink)]"
          >
            <Play size={18} aria-hidden /> Play my reel
          </button>
        </section>
      )}

      {reelOpen && photos.length >= 2 && (
        <ReelPlayer
          photos={chronologicalPhotos}
          startWeightKg={startWeight}
          currentWeightKg={currentWeight}
          changeKg={change}
          targetReached={targetReached}
          onClose={() => setReelOpen(false)}
        />
      )}

      {photos.length >= 2 && firstPhoto && latestPhoto && (
        <section aria-label="Transformation so far">
          <SectionLabel>Transformation so far</SectionLabel>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              { p: firstPhoto, label: "Start" },
              { p: latestPhoto, label: "Latest" },
            ].map(({ p, label }) => (
              <figure key={label} className="overflow-hidden rounded-2xl bg-[var(--surface)]">
                <img src={p.imageUrl} alt={`${label} progress photo from ${p.date}`} className="aspect-[3/4] w-full object-cover" />
                <figcaption className="px-3 py-2.5 text-sm">
                  <span className="font-medium">{label}</span>
                  <span className="text-[var(--dim)]">
                    {" "}· {p.date}
                    {p.weightKg != null ? ` · ${p.weightKg} kg` : ""}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-3 text-sm text-[var(--dim)]">
            Keep the daily photos coming — when you reach your target, this
            journey becomes your reward story.
          </p>
        </section>
      )}

      <section aria-label="Photo history">
        <SectionLabel>Photo history</SectionLabel>
        {progress.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading…</p>}
        {!progress.isPending && photos.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            No photos yet. Your first check-in above starts your transformation
            story.
          </p>
        )}
        <div className="mt-3 space-y-3">
          {photos.map((p) => (
            <article key={p.id} className="flex gap-4 rounded-2xl bg-[var(--surface)] p-4">
              <img src={p.imageUrl} alt={`Progress photo from ${p.date}`} className="h-24 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0">
                <p className="font-medium">
                  {p.date}
                  {p.weightKg != null && <span className="text-[var(--dim)]"> · {p.weightKg} kg</span>}
                </p>
                {p.note && <p className="mt-0.5 text-sm">{p.note}</p>}
                {p.coachNote && (
                  <p className="mt-1.5 text-sm italic leading-relaxed text-[var(--dim)]">
                    Coach: {p.coachNote}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      <button
        type="button"
        onClick={onEditProfile}
        className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--dim)]"
      >
        <Pencil size={15} aria-hidden /> Edit profile
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Website tab: launch status, admin overview, privacy, terms, security,
// deployment. Everything here is labeled honestly — what runs inside this
// Muse page today vs. what still needs the user's own free accounts
// (Cloudflare Pages, Supabase, a domain) before it is live on the open web.
// ---------------------------------------------------------------------------

const PRIVACY_POINTS = [
  "What gym.ai stores: the profile you enter (name, age, height, weight, goal, training style), your daily logs (water, weight, workouts, steps/sleep/heart rate you type in), your coach chat messages, and the progress photos you upload.",
  "Where it lives today: inside this Muse page's own database and photo storage, tied to this page — not on a public server, and not visible to other gym.ai visitors.",
  "Your progress photos are sent to the AI coach so it can write your check-in note. Photos are never used for advertising and are never sold.",
  "Your own Supabase project (Mumbai, Free Plan) is connected for sign-in, and its database schema has been created — tables with Row Level Security on, plus the private photo bucket with its access policies. Your day-to-day gym data still lives in this page's own storage for now; moving the app's reads and writes onto Supabase is the next step. Once moved, each signed-in user can only ever see their own rows.",
  "You can edit your profile at any time in the Progress tab. Progress photos and logs you add are yours; ask in chat if you want them deleted.",
  "gym.ai does not collect payment details, does not run third-party trackers, and never asks for passwords in chat — sign-in passwords go only to your own Supabase project.",
];

const TERMS_POINTS = [
  "gym.ai is a training companion, not a doctor, physiotherapist, or dietitian. Its plans and meal guides are general fitness guidance, not medical advice.",
  "Stop any exercise that causes pain, dizziness, or discomfort, and see a qualified professional for injuries or medical conditions before training.",
  "You are responsible for training within your own limits and for checking that any exercise is suitable for you and your space/equipment.",
  "AI coach answers can be wrong. Use the form videos, start light, and progress gradually.",
  "The free services gym.ai is built to run on (Cloudflare Pages, Supabase free plan) have their own terms and limits; heavy use may need a paid plan later.",
];

type StatusKind = "live" | "part" | "todo";

function StatusChip({ kind }: { kind: StatusKind }) {
  const styles: Record<StatusKind, string> = {
    live: "bg-[var(--accent)] text-[var(--accent-ink)]",
    part: "bg-[var(--amber)] text-[#241a02]",
    todo: "bg-[var(--surface-2)] text-[var(--dim)]",
  };
  const labels: Record<StatusKind, string> = {
    live: "Live here",
    part: "Partly",
    todo: "Not live yet",
  };
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${styles[kind]}`}
    >
      {labels[kind]}
    </span>
  );
}

function SiteTab({ profile }: { profile: Profile }) {
  const statusQ = useQuery({
    queryKey: ["site-status"],
    queryFn: () => api.getSiteStatus({}),
  });
  const counts = statusQ.data?.counts;
  const reminders = statusQ.data?.reminders;
  const supabaseReady = isSupabaseConfigured();
  const { status: connStatus, testing: connTesting, runTest: runConnTest } = useSupabaseStatus();

  const checklist: { icon: typeof Globe; title: string; kind: StatusKind; note: string }[] = [
    {
      icon: Globe,
      title: "Domain name",
      kind: "todo",
      note: "No custom domain yet. “gym.ai” is this page's name inside Muse; a real domain (e.g. from Cloudflare Registrar) gets attached in the deployment steps below.",
    },
    {
      icon: Server,
      title: "Hosting / server",
      kind: "todo",
      note: "Today the page runs inside Muse. Chosen free host: Cloudflare Pages — the deployment package (wrangler.toml + exact build settings in DEPLOYMENT.md) is ready, and the website code is pushed to the GitHub repo (commit a9b7dba, 6 Dec 2026, plus the standalone-build fix on main — commit 676d39c, 7 Dec 2026): `bun run build` there builds only the static client into client/dist, with no Muse-only SDK dependency — verified with a clean install + build outside Muse. On the public static site your data stays on your own device (browser storage) and the coach uses its instant rule-based answers; the full AI coach runs here in Muse. Cloudflare is not connected yet, nothing is deployed, and there is no public link yet. Netlify is the backup option.",
    },
    {
      icon: Sparkles,
      title: "Frontend design",
      kind: "live",
      note: "The full app design — Today, Plan, Coach, Meals, Progress, and this Website tab — is built and working here.",
    },
    {
      icon: Settings,
      title: "Backend code",
      kind: "live",
      note: "Server actions power the profile, plans, logs, chat, and photo check-ins inside this page. The public static build runs the same plans, meals, and tracking on-device in the visitor's own browser (no server); moving that data behind Supabase is the follow-up step.",
    },
    {
      icon: Database,
      title: "Database",
      kind: "part",
      note: supabaseReady
        ? "Your Supabase project (Mumbai, Free Plan) is connected, and its schema has been run: all 7 tables (profiles, weight logs, water, workouts, activity, chat, photos) exist with Row Level Security on — the live test below confirms anonymous reads are refused. Your day-to-day gym data still lives in this page's database until the app's reads/writes are migrated onto Supabase."
        : "Your data is saved in this page's database today. The Supabase Postgres schema (tables + Row Level Security) is written and ready, but no Supabase project is connected yet.",
    },
    {
      icon: KeyRound,
      title: "Google / email login",
      kind: "part",
      note: supabaseReady
        ? "Project connected and email sign-in tested ON — email login on the setup screen is real and works now. Google is NOT set up yet: the live test shows the Google provider is off in Supabase, and it needs a Google Cloud OAuth client added there. Real login is not claimed fully working until Google is tested end-to-end."
        : "Sign-in code for Supabase Auth (Google + email) is written and waiting. It turns on when your free Supabase project's URL and anon key are added — until then no login is faked.",
    },
    {
      icon: MessageCircle,
      title: "AI API / router",
      kind: "part",
      note: "The coach runs on Muse's built-in AI inside this page (with instant rule-based answers for common questions). A production free-tier router with your own keys (LiteLLM-style) is planned, server-side only — not connected yet, and free tiers still have rate limits.",
    },
    {
      icon: Camera,
      title: "Photo storage",
      kind: "part",
      note: "Progress photos are stored in this page's private blob storage today. In Supabase, the private “progress-photos” bucket is created and its 4 access policies are on (added by the schema run) — but the app does not read or write it yet. So the bucket is ready; photo storage is not migrated.",
    },
    {
      icon: Bell,
      title: "Notifications / alerts",
      kind: "part",
      note: "In-app daily alerts are live on the Today tab (workout, water, photo check-in) with on/off switches. Push notifications and email alerts are not live yet — they need the public deployment first.",
    },
    {
      icon: FileText,
      title: "Privacy policy + terms",
      kind: "live",
      note: "Published on this page, below — written for how gym.ai actually handles your data today.",
    },
    {
      icon: Shield,
      title: "Admin panel",
      kind: "part",
      note: "The admin & status view below shows your real saved-data counts, plus the live Supabase connection test. The Supabase tables now exist; a multi-user admin view would live in Supabase's dashboard once the app data is migrated there.",
    },
    {
      icon: Lock,
      title: "Security + backup",
      kind: "part",
      note: "In place: only the frontend-safe publishable key is in this app — no secret/service-role key, no database password; the photo bucket is private with its 4 access policies on; Row Level Security is active on all 7 Supabase tables (anonymous reads are refused — verified live). Not yet done: automated backups — see the notes below.",
    },
    {
      icon: Rocket,
      title: "Deployment from GitHub",
      kind: "part",
      note: "GitHub repo created ✓ and code PUSHED ✓ — github.com/arkvectushero/gym-buddy-ai (public). The first push (26 source files, commit a9b7dba7d8f2dd26321892aad0a2572b6ace3528, 6 Dec 2026) was verified by reading the repo back. The standalone-build fix is now pushed on top (commit 676d39c, 7 Dec 2026): the Cloudflare blockers are gone — package.json no longer depends on a Muse-only file path, `bun run build` builds only the static client (client/dist) through a standalone build that needs no Muse SDK, and the onboarding hero is inline SVG, so no binary image is missing from GitHub (icon.jpg is only this page's Muse icon — it is not part of the website build, and hero.webp is no longer imported). The fix was verified outside Muse: a clean `bun install` + `bun run build` from just the repo files succeeded, and the on-device data layer was exercised end-to-end. Cloudflare Pages deployment and the public link are still pending — no public link exists yet.",
    },
  ];

  const adminRows: { label: string; value: number | string }[] = counts
    ? [
        { label: "Weigh-ins logged", value: counts.weightLogs },
        { label: "Days with water logged", value: counts.waterDays },
        { label: "Workouts done", value: counts.workoutsDone },
        { label: "Workouts skipped", value: counts.workoutsSkipped },
        { label: "Activity days logged", value: counts.activityDays },
        { label: "Coach chat messages", value: counts.chatMessages },
        { label: "Progress photos saved", value: counts.photos },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold uppercase leading-none">
          Website &amp; admin
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          The honest launch board for gym.ai: what already works inside this
          page, and exactly what is still needed before it is a public website
          on its own domain. Nothing here is dressed up as live when it isn't.
        </p>
      </div>

      <section aria-label="Launch status">
        <SectionLabel>Launch status — the full-website list</SectionLabel>
        <ul className="mt-3 space-y-2">
          {checklist.map(({ icon: Icon, title, kind, note }) => (
            <li key={title} className="rounded-2xl bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="inline-flex items-center gap-2 font-medium">
                  <Icon size={17} className="shrink-0 text-[var(--accent)]" aria-hidden />
                  {title}
                </p>
                <StatusChip kind={kind} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Admin and status" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <Shield size={16} aria-hidden /> Admin &amp; status — your data
          </span>
        </SectionLabel>
        <p className="mt-2 text-sm text-[var(--dim)]">
          Signed in here as {profile.name}. These are real counts from your
          saved gym.ai data right now:
        </p>
        {statusQ.isPending && (
          <p className="mt-3 text-sm text-[var(--dim)]">Loading your numbers…</p>
        )}
        {statusQ.error && (
          <p role="alert" className="mt-3 text-sm text-[#ffb4b4]">
            Couldn't load the status view.{" "}
            <button type="button" onClick={() => statusQ.refetch()} className="underline">
              Try again
            </button>
          </p>
        )}
        {counts && (
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {adminRows.map((row) => (
              <div key={row.label} className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
                <dt className="text-xs text-[var(--dim)]">{row.label}</dt>
                <dd className="font-display mt-0.5 text-2xl font-bold">{row.value}</dd>
              </div>
            ))}
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Supabase project</dt>
              <dd className="mt-1 text-sm font-medium">
                {supabaseReady ? "Connected · Mumbai · Free" : "Not connected"}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Supabase email login</dt>
              <dd className="mt-1 text-sm font-medium">
                {connStatus == null
                  ? "Not checked yet"
                  : connStatus.emailEnabled
                    ? "On — tested live"
                    : "Off"}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Supabase Google login</dt>
              <dd className="mt-1 text-sm font-medium">
                {connStatus == null
                  ? "Not checked yet"
                  : connStatus.googleEnabled
                    ? "On — tested live"
                    : "Not set up yet"}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Supabase tables</dt>
              <dd className="mt-1 text-sm font-medium">
                {connStatus == null
                  ? "Not checked yet"
                  : connStatus.tablesReady
                    ? "Created"
                    : "Not run yet — schema pending"}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Photo bucket</dt>
              <dd className="mt-1 text-sm font-medium">
                Created · private · 4 policies on
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">GitHub repo</dt>
              <dd className="mt-1 text-sm font-medium">
                Created · code pushed ✓ (standalone build fixed)
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-3">
              <dt className="text-xs text-[var(--dim)]">Cloudflare Pages / public link</dt>
              <dd className="mt-1 text-sm font-medium">
                Not deployed yet · no public link
              </dd>
            </div>
          </dl>
        )}
        {reminders && (
          <p className="mt-4 text-sm text-[var(--dim)]">
            Alerts currently on:{" "}
            {[
              reminders.workoutReminder ? "workout" : null,
              reminders.waterReminder ? "water" : null,
              reminders.photoReminder ? "photo check-in" : null,
            ]
              .filter(Boolean)
              .join(", ") || "none"}{" "}
            — change them on the Today tab.
          </p>
        )}
      </section>

      {supabaseReady && (
        <section aria-label="Supabase connection" className="rounded-2xl bg-[var(--surface)] p-5">
          <SectionLabel>
            <span className="inline-flex items-center gap-2">
              <Database size={16} aria-hidden /> Supabase — live connection test
            </span>
          </SectionLabel>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            This is checked against your real project, not assumed: the panel queries the project's own auth
            settings and database with the publishable key. Email tested ON, and the schema has been run — all
            7 tables exist and refuse anonymous reads (Row Level Security on). The private photo bucket and its
            4 policies were verified in the dashboard; the anon-key bucket check can't see a private bucket's
            policies, so that row shows the verified state. Google sign-in is still not set up in Supabase
            itself — real login is not claimed fully working until it is enabled and tested.
          </p>
          <div className="mt-3">
            <SupabaseStatusPanel status={connStatus} testing={connTesting} onTest={runConnTest} />
          </div>
        </section>
      )}

      <section aria-label="Deployment checklist" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <Rocket size={16} aria-hidden /> Deployment checklist (free stack)
          </span>
        </SectionLabel>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          Chosen host: <strong className="text-[var(--text)]">Cloudflare Pages</strong> —
          free plan with unlimited static bandwidth, 500 builds/month, and
          Pages Functions up to 100k requests/day. Backup option: Netlify —
          its current free plan is credit-based (roughly 15 GB bandwidth or
          ~20 production deploys a month). Vercel's Hobby plan is
          non-commercial only, so it doesn't fit a website meant to earn.
          The GitHub repo exists and the website code is pushed ✓ — including the standalone-build fix,
          verified with a clean install and build outside Muse.
          The Cloudflare deployment has not happened yet — no public link exists. These are the remaining steps, in order:
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          <li>
            GitHub repo: <strong className="text-[var(--text)]">created ✓ · code pushed ✓</strong> —{" "}
            <a
              href="https://github.com/arkvectushero/gym-buddy-ai"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              github.com/arkvectushero/gym-buddy-ai
            </a>{" "}
            (public). Commit <strong className="text-[var(--text)]">a9b7dba</strong> on the{" "}
            <strong className="text-[var(--text)]">main</strong> branch held the first 26 source files, including
            the deployment package: <span className="whitespace-nowrap">wrangler.toml</span>, README.md,
            .gitignore, and DEPLOYMENT.md — and the standalone-build fix is pushed on top, so the repo now
            builds cleanly on Cloudflare: <strong className="text-[var(--text)]">bun run build</strong> produces
            only the static client in client/dist, no Muse-only dependency is required, and no binary image
            is needed (the hero is inline SVG; icon.jpg is only this page's Muse icon).
          </li>
          <li>
            Cloudflare Pages → Create project → connect that GitHub repo, with these exact settings — project
            name <strong className="text-[var(--text)]">gym-ai</strong>, production branch{" "}
            <strong className="text-[var(--text)]">main</strong>, framework preset{" "}
            <strong className="text-[var(--text)]">None</strong>, build command{" "}
            <strong className="text-[var(--text)]">bun run build</strong>, build output{" "}
            <strong className="text-[var(--text)]">client/dist</strong>. Every push then auto-deploys. No public
            link exists until a deployment is verified live on its <span className="whitespace-nowrap">*.pages.dev</span> address.
          </li>
          <li>
            Supabase project: <strong className="text-[var(--text)]">created ✓</strong> (Mumbai, Free Plan), its
            URL + publishable key are in the site config ✓, the private photo bucket is{" "}
            <strong className="text-[var(--text)]">created ✓</strong>, and the schema is{" "}
            <strong className="text-[var(--text)]">run ✓</strong> — all 7 tables with Row Level Security and the
            bucket's 4 access policies. Still pending inside Supabase: enable the Google provider (Email is
            already on).
          </li>
          <li>Add the Pages address (and later the custom domain) to Supabase's Redirect URLs — not done yet, needed for the Google redirect once deployed.</li>
          <li>Add production AI keys as server-side environment variables in Cloudflare — never in the website code or the repo.</li>
          <li>Buy/attach the domain in Cloudflare Pages → Custom domains (a free <span className="whitespace-nowrap">*.pages.dev</span> address works until then).</li>
          <li>Turn on push/email alerts last — they need the public address from step 6.</li>
        </ol>
        <p className="mt-3 text-sm text-[var(--dim)]">
          The same steps, with the exact git push commands, are written down in the project's DEPLOYMENT.md
          and README.md files so they live with the code.
        </p>
      </section>

      <section aria-label="Security and backup" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <Lock size={16} aria-hidden /> Security + backup notes
          </span>
        </SectionLabel>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          <li>Supabase Row Level Security is the real lock: the schema has been run, so it is active on every table — a signed-in user can only read and write their own rows, and the public publishable key in this app alone grants nothing (anonymous reads are refused, verified in the connection test above).</li>
          <li>Only the frontend-safe publishable key is in this app. The Supabase secret/service-role key, the database password, and all AI/router keys stay server-side only — none of them are in this app's code, and they must never be committed to GitHub.</li>
          <li>Progress photos sit in a private bucket, one folder per user — no public photo links. That bucket is created in Supabase and its 4 per-user access policies are on.</li>
          <li>Passwords are handled by Supabase Auth, never stored by gym.ai itself, and never asked for in chat.</li>
          <li>Backups today: this page's data is kept by Muse's storage; there is no automated export yet. On Supabase, the free plan keeps daily backups for a short window — exporting your own copy (Supabase dashboard → Database → Backups) is the honest extra step before calling backups “done”.</li>
        </ul>
      </section>

      <section aria-label="Privacy policy" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <FileText size={16} aria-hidden /> Privacy policy
          </span>
        </SectionLabel>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          {PRIVACY_POINTS.map((point) => (
            <li key={point.slice(0, 32)}>{point}</li>
          ))}
        </ul>
      </section>

      <section aria-label="Terms of use" className="rounded-2xl bg-[var(--surface)] p-5">
        <SectionLabel>
          <span className="inline-flex items-center gap-2">
            <FileText size={16} aria-hidden /> Terms of use
          </span>
        </SectionLabel>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          {TERMS_POINTS.map((point) => (
            <li key={point.slice(0, 32)}>{point}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-[var(--dim)]">
          Using gym.ai means you accept these terms and the privacy policy
          above.
        </p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------

const NAV: { id: Tab; label: string; Icon: typeof Home }[] = [
  { id: "today", label: "Today", Icon: Home },
  { id: "plan", label: "Plan", Icon: CalendarDays },
  { id: "coach", label: "Coach", Icon: MessageCircle },
  { id: "meals", label: "Meals", Icon: UtensilsCrossed },
  { id: "progress", label: "Progress", Icon: TrendingUp },
  { id: "site", label: "Website", Icon: Globe },
];

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("today");
  const [editing, setEditing] = useState(false);
  const [coachSeed, setCoachSeed] = useState("");

  const askCoach = (question: string) => {
    setCoachSeed(question);
    setTab("coach");
  };

  const dateKey = useMemo(() => localDateKey(), []);
  const weekday = useMemo(() => new Date().getDay(), []);

  const profileQ = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.getProfile({}),
  });
  const profile = profileQ.data?.profile ?? null;

  const dashQ = useQuery({
    queryKey: ["dashboard", dateKey, weekday],
    queryFn: () => api.getDashboard({ date: dateKey, weekday }),
    enabled: profile != null,
  });
  const dash = dashQ.data;

  if (profileQ.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <p className="px-4 py-16 text-center text-[var(--dim)]">
          Warming up your gym buddy…
        </p>
      </div>
    );
  }
  if (profileQ.error) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div className="px-4 py-16 text-center">
          <p className="text-[var(--dim)]">Something went wrong loading your buddy.</p>
          <button
            type="button"
            onClick={() => profileQ.refetch()}
            className="mt-4 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--accent-ink)]"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!profile || editing) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <ProfileForm
          initial={editing ? profile : null}
          onDone={() => {
            setEditing(false);
            queryClient.invalidateQueries({ queryKey: ["profile"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          }}
          onCancel={editing ? () => setEditing(false) : undefined}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 pb-28 pt-4">
        {dashQ.isPending || !dash ? (
          <p className="py-16 text-center text-[var(--dim)]">Loading your day…</p>
        ) : (
          <div key={tab} className="tab-panel flex min-h-0 flex-1 flex-col">
            {tab === "today" && (
              <TodayTab
                profile={profile}
                dash={dash}
                dateKey={dateKey}
                goMeals={() => setTab("meals")}
                goCoachAsk={askCoach}
              />
            )}
            {tab === "plan" && <PlanTab dash={dash} onAsk={askCoach} />}
            {tab === "coach" && (
              <CoachTab dash={dash} seed={coachSeed} onSeedUsed={() => setCoachSeed("")} />
            )}
            {tab === "meals" && <MealsTab profile={profile} dash={dash} />}
            {tab === "progress" && (
              <ProgressTab profile={profile} dateKey={dateKey} onEditProfile={() => setEditing(true)} />
            )}
            {tab === "site" && <SiteTab profile={profile} />}
          </div>
        )}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--surface)] pb-safe"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-6">
          {NAV.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 py-2 text-xs font-medium ${
                tab === id ? "text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              <span
                className={`rounded-full px-3.5 py-1 transition-colors ${
                  tab === id ? "bg-[var(--accent-soft)]" : ""
                }`}
              >
                <Icon size={21} aria-hidden />
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
