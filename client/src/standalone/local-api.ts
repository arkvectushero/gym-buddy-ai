// On-device data layer for the standalone (public static) build of gym.ai.
//
// Inside Muse, the app's actions run on the server (profile, logs, chat,
// photos in the artifact's database/blobs, AI coach via ctx.inference).
// Cloudflare Pages serves only static files, so the standalone build swaps
// the action client for this implementation: the same action names, the
// same response shapes, the same plan/meal templates (imported from
// server/src/plans.ts), and the same coaching maths — persisted in the
// visitor's own browser localStorage instead of a server database.
//
// Honest limits of the static host, mirrored in the UI copy:
//  - No AI backend is connected here, so the coach answers with the same
//    instant rule-based answers the server uses for common questions, and
//    its plan-basics fallback for everything else. Nothing claims to be AI.
//  - Progress photos are kept as data URLs in localStorage (the file shim
//    downscales large images first); browser storage quotas apply.
//  - Supabase sign-in still works independently (client/src/supabase.ts);
//    it does not move this on-device data, exactly as the app states.

import {
  mealPlan,
  weeklyPlan,
  type Goal,
  type Level,
  type Place,
  type Style,
} from "../../../server/src/plans";

// ---------------------------------------------------------------------------
// Stored state
// ---------------------------------------------------------------------------

export interface LocalProfile {
  name: string;
  gender: "male" | "female" | "other";
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number | null;
  bodyFatPct: number | null;
  activityLevel: "sedentary" | "light" | "active" | "athlete";
  goal: Goal;
  style: Style;
  level: Level;
  place: Place;
}

interface WeightLog {
  date: string;
  weightKg: number;
}
interface WaterLog {
  date: string;
  ml: number;
}
interface WorkoutLog {
  date: string;
  sessionName: string;
  status: "done" | "skipped";
}
interface ActivityLog {
  date: string;
  steps: number | null;
  sleepMinutes: number | null;
  restingHr: number | null;
}
interface ChatMessage {
  id: number;
  role: "user" | "coach";
  content: string;
}
interface PhotoRow {
  id: number;
  date: string;
  dataUrl: string;
  weightKg: number | null;
  note: string;
  coachNote: string | null;
}
interface Reminders {
  workoutReminder: boolean;
  waterReminder: boolean;
  photoReminder: boolean;
}

interface LocalState {
  profile: LocalProfile | null;
  weightLogs: WeightLog[];
  waterLogs: WaterLog[];
  workoutLogs: WorkoutLog[];
  activityLogs: ActivityLog[];
  chatMessages: ChatMessage[];
  photos: PhotoRow[];
  reminders: Reminders;
  nextId: number;
}

const STORAGE_KEY = "gym-ai:standalone:v1";
const DEFAULT_REMINDERS: Reminders = {
  workoutReminder: true,
  waterReminder: true,
  photoReminder: true,
};

function emptyState(): LocalState {
  return {
    profile: null,
    weightLogs: [],
    waterLogs: [],
    workoutLogs: [],
    activityLogs: [],
    chatMessages: [],
    photos: [],
    reminders: { ...DEFAULT_REMINDERS },
    nextId: 1,
  };
}

function loadState(): LocalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    return { ...emptyState(), ...parsed, reminders: { ...DEFAULT_REMINDERS, ...(parsed.reminders ?? {}) } };
  } catch {
    return emptyState();
  }
}

function saveState(state: LocalState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode): the in-memory result of
    // this call still returns, and the next load falls back to what fit.
  }
}

// ---------------------------------------------------------------------------
// Profile maths — identical formulas to server/src/actions.ts
// ---------------------------------------------------------------------------

function waterGoalMl(weightKg: number): number {
  return Math.round((weightKg * 35) / 250) * 250;
}

function profileOut(p: LocalProfile) {
  const bmi = p.weightKg / Math.pow(p.heightCm / 100, 2);
  return {
    ...p,
    bmi: Math.round(bmi * 10) / 10,
    waterGoalMl: waterGoalMl(p.weightKg),
    proteinGoalG: Math.round(p.weightKg * 1.8),
  };
}

function localTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Coach quick answers + fallback — the server's rule-based answers, copied
// so the static coach behaves exactly like the server's instant path.
// ---------------------------------------------------------------------------

function quickAnswer(message: string, p: LocalProfile): string | null {
  const m = message.toLowerCase();
  const protein = Math.round(p.weightKg * 1.8);
  const water = waterGoalMl(p.weightKg);
  const first = p.name.split(" ")[0] || p.name;

  if (/\b(hi|hello|hey|namaste|yo)\b/.test(m) && m.length < 30) {
    return `Hey ${first}! Ready when you are. Ask me about today's workout, your protein target (${protein} g/day), water (${water} ml/day), or tap any exercise's Watch button for form videos.`;
  }
  if (m.includes("thank")) {
    return `Anytime, ${first}. That's what a buddy is for — now go earn the next check-in.`;
  }
  if (
    m.includes("pain") ||
    m.includes("injur") ||
    m.includes("dizz") ||
    m.includes("hurt")
  ) {
    return "Stop the workout if something hurts, feels dizzy, or a joint feels wrong — pain is information, not weakness. Rest, and if it keeps happening, see a doctor or physio before training that movement again. I'm a training buddy, not a doctor.";
  }
  if (m.includes("protein")) {
    return `Your protein target is about ${protein} g per day (roughly 1.8 g per kg of your ${p.weightKg} kg body weight). Budget-friendly ways to hit it: eggs, milk, curd, paneer, soya chunks, dal, rajma, chana, or chicken. Spread it across your meals — your Meals tab is built around exactly this.`;
  }
  if (m.includes("water") || m.includes("hydrat") || m.includes("drink")) {
    return `Aim for about ${water} ml of water a day at your weight. Easiest system: one glass when you wake up, one with every meal, and sips through your workout. The Today tab tracks it glass by glass — pale yellow urine means you're on track.`;
  }
  if (m.includes("rest between") || m.includes("how long should i rest")) {
    return "Rest guide: 90–120 seconds after your first heavy lift of the day, 60–90 seconds for most other exercises, and 30–60 seconds for timed holds and core work. Your plan already shows a rest time next to every exercise — when your breathing is back and the last set's burn has faded, go.";
  }
  if (m.includes("sore") || m.includes("soreness") || m.includes("doms")) {
    return "Soreness 24–48 hours after a hard session (DOMS) is normal, especially on new exercises. Walk, hydrate, hit your protein, and sleep — it fades as your body adapts over 2–3 weeks. Sharp or joint pain is different: stop and get it checked.";
  }
  if (m.includes("warm up") || m.includes("warmup") || m.includes("warm-up")) {
    return "Simple 5-minute warm-up: 2 minutes of easy cardio (brisk walk, cycling, jumping jacks), then 10 bodyweight reps of movements like today's first exercise, then one light practice set before your working weight. Never load a cold muscle heavy.";
  }
  if (m.includes("sleep") || m.includes("recover")) {
    return "Recovery is where the growth actually happens: 7–9 hours of sleep, protein in every meal, and your water goal. Your rest days are in the plan on purpose — muscles are built between sessions, not during them. Log your sleep in the Watch & activity section and I'll keep it in mind.";
  }
  if (
    m.includes("skip") ||
    m.includes("motivat") ||
    m.includes("lazy") ||
    m.includes("give up") ||
    m.includes("tired today")
  ) {
    return `${first}, motivation is weather — discipline is climate. Shrink the session instead of skipping it: do just the first exercise, ten honest minutes. Nine times out of ten you'll finish the whole thing, and the streak stays alive. Future you is watching.`;
  }
  if (m.includes("rest day") || m.includes("day off") || m.includes("off day")) {
    return "Rest days are training days for your nervous system: walk, stretch, eat your protein, hydrate, sleep. Your plan's rest days are placed where your muscles need them — don't trade them away, earn them.";
  }
  if (m.includes("creatine") || m.includes("whey") || m.includes("supplement")) {
    return `Food first, always: your protein target is ~${protein} g/day and real meals get you most of the way. Whey is just convenient protein, not magic; creatine monohydrate (3–5 g/day) is the one supplement with strong evidence behind it. No fat-burners, no shortcuts — and check with a doctor before starting anything new.`;
  }
  if (m.includes("stretch") || m.includes("mobility") || m.includes("flexib")) {
    return "Five minutes daily beats one long weekly session: hip openers, cat-cow, thoracic rotations, and a gentle chest/shoulder stretch cover most lifters. Move slowly, breathe into each position, never force a painful range. Your plan's mobility days have the exact flow.";
  }
  return null;
}

function fallbackAnswer(p: LocalProfile): string {
  const protein = Math.round(p.weightKg * 1.8);
  const water = waterGoalMl(p.weightKg);
  return [
    "On this public static site my full AI brain isn't connected yet, but the basics never change:",
    `• Protein: ~${protein} g/day from eggs, dal, paneer, soya, curd, milk, or chicken.`,
    `• Water: ~${water} ml/day — track it on the Today tab.`,
    "• Training: follow today's session in your plan, rest 60–120 sec between sets, stop if anything hurts.",
    "Ask me a quick question about protein, water, rest, soreness, warm-ups, sleep, or motivation and I'll answer instantly from your numbers.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Actions — same names and response shapes as server/src/actions.ts
// ---------------------------------------------------------------------------

export const localApi = {
  async getProfile(_args: Record<string, never>) {
    const s = loadState();
    return { profile: s.profile ? profileOut(s.profile) : null };
  },

  async saveProfile(args: LocalProfile) {
    const s = loadState();
    const isNew = s.profile == null;
    const profile: LocalProfile = { ...args };
    s.profile = profile;
    if (isNew) {
      // The starting weight becomes the first weight-log entry, mirroring
      // the server, so the progress chart has a real baseline from day one.
      s.weightLogs.push({ date: localTodayKey(), weightKg: args.weightKg });
    }
    saveState(s);
    return { profile: profileOut(profile) };
  },

  async getDashboard(args: { date: string; weekday: number }) {
    const s = loadState();
    const reminders = s.reminders;
    const p = s.profile;
    if (!p) {
      return {
        hasProfile: false,
        today: null,
        week: [null, null, null, null, null, null, null],
        meals: [],
        waterMl: 0,
        waterGoalMl: 0,
        todayStatus: null,
        weekStatus: [null, null, null, null, null, null, null],
        streak: 0,
        latestWeightKg: null,
        activity: null,
        reminders,
      };
    }

    const week = weeklyPlan(p.style, p.place, p.level).map((d) =>
      d
        ? {
            focus: d.focus,
            minutes: d.minutes ?? 45,
            exercises: d.exercises.map((e) => ({
              name: e.name,
              sets: e.sets,
              cue: e.cue,
              rest: e.rest ?? "60–90 sec",
            })),
          }
        : null,
    );
    const mondayIndex = (args.weekday + 6) % 7; // JS Sun=0 → Mon=0
    const today = week[mondayIndex] ?? null;

    const waterMl = s.waterLogs
      .filter((r) => r.date === args.date)
      .reduce((sum, r) => sum + r.ml, 0);

    const keyOf = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const [yy = 1970, mm = 1, dd = 1] = args.date.split("-").map(Number);
    const monday = new Date(yy, mm - 1, dd);
    monday.setDate(monday.getDate() - mondayIndex);
    const weekKeys = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return keyOf(d);
    });

    const latestByDate = new Map<string, "done" | "skipped">();
    for (const r of [...s.workoutLogs].reverse()) {
      if (!latestByDate.has(r.date)) latestByDate.set(r.date, r.status);
    }
    const todayStatus = latestByDate.get(args.date) ?? null;
    const weekStatus = weekKeys.map((k) => latestByDate.get(k) ?? null);

    const doneDates = new Set(
      s.workoutLogs.filter((r) => r.status === "done").map((r) => r.date),
    );
    let streak = 0;
    const cursor = new Date(yy, mm - 1, dd);
    if (!doneDates.has(args.date)) cursor.setDate(cursor.getDate() - 1);
    for (;;) {
      if (!doneDates.has(keyOf(cursor))) break;
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const latestWeight = s.weightLogs[s.weightLogs.length - 1];
    const activityRow = [...s.activityLogs]
      .reverse()
      .find((r) => r.date === args.date);

    return {
      hasProfile: true,
      today,
      week,
      meals: mealPlan(p.goal),
      waterMl,
      waterGoalMl: waterGoalMl(p.weightKg),
      todayStatus,
      weekStatus,
      streak,
      latestWeightKg: latestWeight?.weightKg ?? null,
      activity: activityRow
        ? {
            steps: activityRow.steps,
            sleepMinutes: activityRow.sleepMinutes,
            restingHr: activityRow.restingHr,
          }
        : null,
      reminders,
    };
  },

  async logWater(args: { date: string; deltaMl: number }) {
    const s = loadState();
    s.waterLogs.push({ date: args.date, ml: args.deltaMl });
    saveState(s);
    const total = Math.max(
      0,
      s.waterLogs
        .filter((r) => r.date === args.date)
        .reduce((sum, r) => sum + r.ml, 0),
    );
    return { waterMl: total };
  },

  async logWorkout(args: {
    date: string;
    sessionName: string;
    status: "done" | "skipped";
  }) {
    const s = loadState();
    s.workoutLogs.push({
      date: args.date,
      sessionName: args.sessionName,
      status: args.status,
    });
    saveState(s);
    return { ok: true as const };
  },

  async logWeight(args: { date: string; weightKg: number }) {
    const s = loadState();
    s.weightLogs.push({ date: args.date, weightKg: args.weightKg });
    saveState(s);
    return { ok: true as const };
  },

  async logActivity(args: {
    date: string;
    steps: number | null;
    sleepMinutes: number | null;
    restingHr: number | null;
  }) {
    if (args.steps == null && args.sleepMinutes == null && args.restingHr == null) {
      throw new Error("Enter at least one of steps, sleep, or resting heart rate.");
    }
    const s = loadState();
    const values = {
      steps: args.steps,
      sleepMinutes: args.sleepMinutes,
      restingHr: args.restingHr,
    };
    const idx = s.activityLogs.findIndex((r) => r.date === args.date);
    if (idx >= 0) s.activityLogs[idx] = { date: args.date, ...values };
    else s.activityLogs.push({ date: args.date, ...values });
    saveState(s);
    return { ok: true as const };
  },

  async getProgress(args: { limit?: number }) {
    const limit = args.limit ?? 60;
    const s = loadState();
    const weights = s.weightLogs.slice(0, limit);
    const photos = [...s.photos]
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        date: r.date,
        imageUrl: r.dataUrl,
        weightKg: r.weightKg,
        note: r.note,
        coachNote: r.coachNote,
      }));
    return {
      weights,
      photos,
      summary: {
        workoutsDone: s.workoutLogs.filter((r) => r.status === "done").length,
        weighIns: weights.length,
        photoDays: new Set(s.photos.map((r) => r.date)).size,
      },
    };
  },

  async addProgressPhoto(args: {
    date: string;
    dataBase64: string;
    mimeType: string;
    weightKg: number | null;
    note?: string;
  }) {
    if (args.mimeType !== "image/jpeg" && args.mimeType !== "image/png") {
      throw new Error("Please use a JPEG or PNG photo.");
    }
    const s = loadState();
    if (!s.profile) throw new Error("Finish your profile setup first.");
    // No AI backend on the static host: the note says so plainly instead of
    // faking a coach read of the photo.
    const coachNote =
      "Photo saved to your journey on this device. The AI photo note isn't connected on this public static site yet — keep showing up daily; consistency is what the camera rewards.";
    const id = s.nextId++;
    s.photos.push({
      id,
      date: args.date,
      dataUrl: `data:${args.mimeType};base64,${args.dataBase64}`,
      weightKg: args.weightKg,
      note: args.note ?? "",
      coachNote,
    });
    if (args.weightKg) {
      s.weightLogs.push({ date: args.date, weightKg: args.weightKg });
    }
    saveState(s);
    return { id, coachNote };
  },

  async getChat(args: { limit?: number }) {
    const limit = args.limit ?? 100;
    const s = loadState();
    return { messages: s.chatMessages.slice(0, limit) };
  },

  async chatWithCoach(args: { message: string }) {
    const s = loadState();
    const p = s.profile;
    if (!p) throw new Error("Finish your profile setup first.");
    s.chatMessages.push({ id: s.nextId++, role: "user", content: args.message });
    // Same hybrid as the server, minus the AI step (no backend here):
    // instant rule-based answers first, plan-basics fallback otherwise.
    const reply = quickAnswer(args.message, p) ?? fallbackAnswer(p);
    s.chatMessages.push({ id: s.nextId++, role: "coach", content: reply });
    saveState(s);
    return { reply, source: "quick" as const };
  },

  async getSiteStatus(_args: Record<string, never>) {
    const s = loadState();
    return {
      hasProfile: s.profile != null,
      counts: {
        weightLogs: s.weightLogs.length,
        waterDays: new Set(s.waterLogs.map((r) => r.date)).size,
        workoutsDone: s.workoutLogs.filter((r) => r.status === "done").length,
        workoutsSkipped: s.workoutLogs.filter((r) => r.status === "skipped")
          .length,
        activityDays: s.activityLogs.length,
        chatMessages: s.chatMessages.length,
        photos: s.photos.length,
      },
      reminders: s.reminders,
    };
  },

  async saveReminders(args: Reminders) {
    const s = loadState();
    s.reminders = { ...args };
    saveState(s);
    return { ok: true as const };
  },
};
